/**
 * D&D 3.5e Supabase Authentication & Multi-User Campaign Module
 * 
 * Handles Google OAuth, Local/Offline Mode, session persistence, page guards,
 * campaign invitation codes, cloud character sharing, and Realtime WebSocket syncing.
 */

const SUPABASE_CONFIG = {
  url: 'https://hruixcdcckaeizaicrtk.supabase.co',
  anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhydWl4Y2RjY2thZWl6YWljcnRrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI5MTU0MDEsImV4cCI6MjEwODQ5MTQwMX0.ocOfQ2qwgZmojhwO6dwvMmwQpMPSnuDvafyhWW7AIbI'
};

let _supabaseClient = null;

function getSupabaseClient() {
  if (_supabaseClient) return _supabaseClient;
  if (typeof window.supabase !== 'undefined' && typeof window.supabase.createClient === 'function') {
    _supabaseClient = window.supabase.createClient(SUPABASE_CONFIG.url, SUPABASE_CONFIG.anonKey);
    return _supabaseClient;
  }
  return null;
}

const SupabaseAuth = {
  client: null,
  _activeChannels: {},

  getClient() {
    if (!this.client) {
      this.client = getSupabaseClient();
    }
    return this.client;
  },

  isLocalMode() {
    try {
      return localStorage.getItem('dnd35_local_mode') === 'true';
    } catch (e) {
      return false;
    }
  },

  setLocalMode(enabled = true) {
    try {
      if (enabled) {
        localStorage.setItem('dnd35_local_mode', 'true');
      } else {
        localStorage.removeItem('dnd35_local_mode');
      }
    } catch (e) {
      console.warn('LocalStorage setLocalMode error:', e);
    }
  },

  getLocalUser() {
    return {
      id: 'local_offline_user',
      email: 'local@device.local',
      user_metadata: {
        name: 'Local Mode',
        full_name: 'Local Mode (Offline)',
        is_local: true
      }
    };
  },

  async getSession() {
    if (this.isLocalMode()) {
      const localUser = this.getLocalUser();
      return { user: localUser, is_local: true };
    }
    const client = this.getClient();
    if (!client) return null;
    try {
      const { data, error } = await client.auth.getSession();
      if (error || !data || !data.session) return null;
      return data.session;
    } catch (e) {
      console.warn('Supabase getSession error:', e);
      return null;
    }
  },

  async getUser() {
    if (this.isLocalMode()) {
      return this.getLocalUser();
    }
    const session = await this.getSession();
    return session ? session.user : null;
  },

  resolveAuthRedirect(customRedirectUrl, origin) {
    const fallback = `${origin}/hub`;
    if (!customRedirectUrl) return fallback;
    try {
      const url = new URL(String(customRedirectUrl), origin);
      return url.origin === origin ? url.href : fallback;
    } catch (e) {
      return fallback;
    }
  },

  async signInWithGoogle(customRedirectUrl = null) {
    const client = this.getClient();
    if (!client) {
      alert('Supabase client could not be loaded. Please check your internet connection.');
      return;
    }

    // Yerel modu kapat
    this.setLocalMode(false);

    // Yönlendirme adresi belirleme
    // Supabase needs an absolute redirect URL: a relative one (the login page passes "?redirect=/hub") does not
    // match the allow list, so Supabase falls back to the project Site URL and a preview deployment never receives
    // the session. Resolve it against this origin; anything on another origin falls back to this origin's /hub.
    const targetUrl = this.resolveAuthRedirect(customRedirectUrl, window.location.origin);

    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: targetUrl,
        queryParams: {
          access_type: 'offline',
          prompt: 'select_account'
        }
      }
    });

    if (error) {
      console.error('Google sign in error:', error);
      alert('An error occurred while signing in: ' + error.message);
    }
  },

  async signOut() {
    this.setLocalMode(false);
    const client = this.getClient();
    if (client) {
      try {
        await client.auth.signOut();
      } catch (e) {
        console.warn('SignOut error:', e);
      }
    }
    // Yerel oturum önbelleklerini temizle ve giriş ekranına yönlendir
    window.location.href = '/login';
  },

  /**
   * Korumalı Sayfa Kalkanı (Auth Guard)
   */
  async requireAuth(options = {}) {
    // Yerel dosya sistemi (file://) protokolünde doğrudan auth kalkanını atla
    if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
      console.log('SupabaseAuth: Auth guard bypassed on file:// protocol (local mode).');
      const localUser = this.getLocalUser();
      this.mountUserProfileUI(localUser, options);
      return localUser;
    }

    // Yerel mod aktifse oturumu sağla ve UI'ı bağla
    if (this.isLocalMode()) {
      const localUser = this.getLocalUser();
      this.mountUserProfileUI(localUser, options);
      return localUser;
    }

    const client = this.getClient();
    if (!client) {
      console.warn('Supabase client not available, waiting 300ms...');
      await new Promise(r => setTimeout(r, 300));
    }

    const session = await this.getSession();
    if (!session || !session.user) {
      // Oturum yok!
      const currentPath = window.location.pathname + window.location.search;
      const redirectParam = encodeURIComponent(currentPath);
      window.location.href = `/login?redirect=${redirectParam}`;
      return null;
    }

    // Oturum var: Kullanıcı arayüz bileşenlerini bağla
    this.mountUserProfileUI(session.user, options);
    return session.user;
  },

  async redirectIfLoggedIn(defaultTarget = '/hub') {
    if (this.isLocalMode()) {
      const urlParams = new URLSearchParams(window.location.search);
      const redirectTarget = urlParams.get('redirect') || defaultTarget;
      window.location.href = redirectTarget;
      return true;
    }
    const session = await this.getSession();
    if (session && session.user) {
      const urlParams = new URLSearchParams(window.location.search);
      const redirectTarget = urlParams.get('redirect') || defaultTarget;
      window.location.href = redirectTarget;
      return true;
    }
    return false;
  },

  mountUserProfileUI(user, options = {}) {
    if (!user) return;
    const isLocal = !!user.user_metadata?.is_local;
    const meta = user.user_metadata || {};
    const name = meta.full_name || meta.name || (user.email ? user.email.split('@')[0] : 'User');
    const avatar = meta.avatar_url || meta.picture || '';

    let container = document.getElementById('supabase-user-pill-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'supabase-user-pill-container';
      container.className = 'w-full';

      const targetNav = document.getElementById('user-profile-slot') ||
                        document.querySelector('header .flex.items-center.gap-2') ||
                        document.getElementById('sync-status-pill')?.parentElement;
      if (targetNav) {
        targetNav.prepend(container);
      } else {
        container.className = 'fixed top-3 right-3 z-40 bg-slate-900/90 border border-slate-700/80 px-2.5 py-1.5 rounded-xl shadow-lg flex items-center gap-2';
        document.body.appendChild(container);
      }
    }

    if (container.parentElement?.id === 'user-profile-slot') {
      container.className = 'w-full';
    } else if (!container.className || container.className.includes('inline-flex')) {
      container.className = 'w-full';
    }

    let avatarHtml;
    if (isLocal) {
      avatarHtml = `<div class="w-6 h-6 rounded-full bg-amber-600/90 border border-amber-400 flex items-center justify-center text-[10px] font-bold text-white shrink-0" title="Local Offline Mode">💻</div>`;
    } else if (avatar) {
      avatarHtml = `<img src="${avatar}" alt="${name}" class="w-6 h-6 rounded-full border border-indigo-400 object-cover shrink-0">`;
    } else {
      avatarHtml = `<div class="w-6 h-6 rounded-full bg-indigo-600 flex items-center justify-center text-xs font-bold text-white shrink-0">${name.charAt(0).toUpperCase()}</div>`;
    }

    const titleAttr = isLocal ? 'Local / Offline Mode (Data Stored on Device)' : (user.email || name);
    const displayName = isLocal ? 'Local Mode' : name;
    const badgeColor = isLocal ? 'text-amber-300' : 'text-white';

    container.innerHTML = `
      <div class="w-full h-9 flex items-center justify-between gap-1.5 bg-slate-900/90 border border-slate-700/80 px-2.5 rounded-xl shadow-md">
        <div class="flex items-center gap-2 min-w-0">
          ${avatarHtml}
          <span class="text-xs font-semibold ${badgeColor} max-w-[105px] truncate" title="${titleAttr}">${displayName}</span>
        </div>
        <button type="button" data-action="auth:sign-out" class="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-rose-950 text-slate-300 hover:text-rose-200 border border-slate-700 hover:border-rose-700 text-[10px] font-bold transition flex items-center gap-1 cursor-pointer shrink-0" title="${isLocal ? 'Exit Local Mode & Return to Login' : 'Sign Out'}">
          <span>🚪</span>
          <span>Sign Out</span>
        </button>
      </div>
    `;

    // Senkronizasyon hapını (sync-status-pill) kullanıcının auth moduna göre otomatik güncelle
    this.updateSyncStatusPill(isLocal ? 'local' : 'cloud_synced');
  },

  /**
   * Üst barda yer alan senkronizasyon hapının (sync-status-pill) görsel durumunu günceller
   * - Supabase bağlı ve yedekliyorsa: Yeşil (🟢 Bulut Senkron)
   * - Yerel modda ise: Sarı (🟡 Yerel Kayıtlı)
   * - Senkronize ediliyorsa: Mavi / İndigo (🔄 Eşitleniyor...)
   */
  updateSyncStatusPill(status = 'local') {
    const pill = document.getElementById('sync-status-pill');
    if (!pill) return;

    const isHub = !!document.getElementById('hub-cards-view');

    if (status === 'cloud_synced' || status === 'connected' || status === 'synced') {
      if (isHub) {
        pill.className = 'cursor-pointer flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 py-1 rounded-xl text-[10px] sm:text-[11px] font-medium bg-emerald-950/80 text-emerald-300 border border-emerald-600 w-full h-9 whitespace-nowrap shadow-sm transition';
      } else {
        pill.className = 'cursor-pointer flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[10px] font-medium bg-emerald-950/80 text-emerald-300 border border-emerald-600 whitespace-nowrap shadow-sm transition truncate';
      }
      pill.title = 'Supabase Cloud Active & Auto-Backing Up (Click for details)';
      pill.innerHTML = `
        <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0"></span>
        <span id="sync-status-text">🟢 <span class="hidden sm:inline">Cloud </span>Synced</span>
      `;
    } else if (status === 'syncing') {
      if (isHub) {
        pill.className = 'cursor-pointer flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 py-1 rounded-xl text-[10px] sm:text-[11px] font-medium bg-indigo-950/80 text-indigo-300 border border-indigo-600 w-full h-9 whitespace-nowrap shadow-sm transition';
      } else {
        pill.className = 'cursor-pointer flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[10px] font-medium bg-indigo-950/80 text-indigo-300 border border-indigo-600 whitespace-nowrap shadow-sm transition truncate';
      }
      pill.title = 'Syncing data to Cloud...';
      pill.innerHTML = `
        <span class="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping shrink-0"></span>
        <span id="sync-status-text">🔄 <span class="hidden sm:inline">Cloud </span>Syncing...</span>
      `;
    } else if (status === 'local' || status === 'offline' || status === 'unconfigured') {
      if (isHub) {
        pill.className = 'cursor-pointer flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 py-1 rounded-xl text-[10px] sm:text-[11px] font-medium bg-amber-950/60 text-amber-300 border border-amber-600/70 w-full h-9 whitespace-nowrap shadow-sm transition';
      } else {
        pill.className = 'cursor-pointer flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[10px] font-medium bg-amber-950/60 text-amber-300 border border-amber-600/70 whitespace-nowrap shadow-sm transition truncate';
      }
      pill.title = 'Local Mode (Data Stored in Browser - Click to Connect to Cloud)';
      pill.innerHTML = `
        <span class="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"></span>
        <span id="sync-status-text">🟡 <span class="hidden sm:inline">Local </span>Saved</span>
      `;
    } else if (status === 'error') {
      if (isHub) {
        pill.className = 'cursor-pointer flex items-center justify-center gap-1 sm:gap-1.5 px-2.5 py-1 rounded-xl text-[10px] sm:text-[11px] font-medium bg-rose-950/80 text-rose-300 border border-rose-600 w-full h-9 whitespace-nowrap shadow-sm transition';
      } else {
        pill.className = 'cursor-pointer flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[10px] font-medium bg-rose-950/80 text-rose-300 border border-rose-600 whitespace-nowrap shadow-sm transition truncate';
      }
      pill.title = 'Cloud Synchronization Error (Click for details)';
      pill.innerHTML = `
        <span class="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0"></span>
        <span id="sync-status-text">⚠️ <span class="hidden sm:inline">Cloud </span>Error</span>
      `;
    }
  },

  /** The last cloud write error as an escaped HTML block, or '' when there was none. */
  _lastSyncErrorHtml() {
    const err = this._lastSyncError;
    if (!err) return '';
    const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const time = new Date(err.at).toLocaleTimeString();
    return `
        <div role="alert" class="rounded-xl border border-rose-600 bg-rose-950/80 p-3 text-xs text-rose-300 flex flex-col gap-1">
          <span class="font-bold">Last Sync Error: ${esc(err.where)} (${esc(time)})</span>
          <span class="text-rose-200" style="word-break:break-word">${esc(err.message)}${err.code ? ' [' + esc(err.code) + ']' : ''}</span>
          ${err.details ? `<span class="text-rose-300/80" style="word-break:break-word">${esc(err.details)}</span>` : ''}
        </div>`;
  },

  /**
   * Senkronizasyon hapına tıklandığında modern bulut yönetim modalını açar
   */
  handlePillClick() {
    // Eski açık modal varsa kapat
    const existing = document.getElementById('cloud-sync-management-modal');
    if (existing) {
      existing.remove();
      return;
    }

    const isLocal = this.isLocalMode();
    const modal = document.createElement('div');
    modal.id = 'cloud-sync-management-modal';
    modal.className = 'fixed inset-0 z-[100000] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm';
    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.remove();
    });

    if (isLocal) {
      modal.innerHTML = `
        <div class="bg-[#131d33] border border-amber-500/50 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden p-5 sm:p-6 text-slate-100 flex flex-col gap-4 transform transition-all">
          <div class="flex items-start justify-between gap-3 border-b border-slate-700/80 pb-3">
            <div class="flex items-center gap-2.5">
              <span class="text-2xl">🟡</span>
              <div>
                <h3 class="text-base font-extrabold text-white">Local Mode (Offline)</h3>
                <p class="text-[11px] text-amber-300/90 font-medium">Your data is stored locally in this browser only</p>
              </div>
            </div>
            <button type="button" class="text-slate-400 hover:text-white p-1 text-sm rounded-lg transition cursor-pointer" data-action="auth:close-sync-modal">✕</button>
          </div>

          <p class="text-xs text-slate-300 leading-relaxed">
            Sign in with your Google account to automatically back up your characters and campaigns to Supabase Cloud and sync instantaneously across mobile and desktop.
          </p>

          <div class="flex flex-col gap-2 pt-2">
            <button type="button" id="modal-btn-login-google" class="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-indigo-950/50 transition active:scale-95 cursor-pointer">
              <span>🔑</span>
              <span>Sign in with Google</span>
            </button>
            <button type="button" class="w-full py-2 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs border border-slate-700 transition cursor-pointer" data-action="auth:close-sync-modal">
              ✕ Cancel (Continue in Local Mode)
            </button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);

      modal.querySelector('#modal-btn-login-google')?.addEventListener('click', () => {
        modal.remove();
        const currentPath = window.location.pathname + window.location.search;
        window.location.href = '/login.html?redirect=' + encodeURIComponent(currentPath);
      });
      return;
    }

    // Bulut Modu Aktif
    const isCharSheet = typeof window.forceCloudSyncPull === 'function';
    modal.innerHTML = `
      <div class="bg-[#131d33] border border-emerald-500/50 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden p-5 sm:p-6 text-slate-100 flex flex-col gap-4 transform transition-all">
        <!-- Başlık -->
        <div class="flex items-start justify-between gap-3 border-b border-slate-700/80 pb-3">
          <div class="flex items-center gap-2.5">
            <span class="w-3 h-3 rounded-full bg-emerald-400 animate-pulse shrink-0"></span>
            <div>
              <h3 class="text-base font-extrabold text-white">Cloud Sync Management</h3>
              <p class="text-[11px] text-emerald-300/90 font-medium">Supabase Multi-Device Synchronization Active</p>
            </div>
          </div>
          <button type="button" class="text-slate-400 hover:text-white p-1 text-sm rounded-lg transition cursor-pointer" data-action="auth:close-sync-modal">✕</button>
        </div>

        <p class="text-xs text-slate-300 leading-relaxed">
          ${isCharSheet 
            ? 'Select an action to synchronize between this screen and your cloud records:' 
            : 'Select an action to synchronize all Hub characters with the cloud immediately:'}
        </p>
${this._lastSyncErrorHtml()}

        <!-- Eylem Butonları -->
        <div class="flex flex-col gap-2.5 pt-1">
          <!-- Buton 1: Buluttan İndir (Çek) -->
          <button type="button" id="modal-btn-sync-pull" class="w-full text-left p-3 rounded-xl bg-slate-900/90 hover:bg-emerald-950/50 border border-emerald-600/60 hover:border-emerald-500 text-white transition duration-150 flex items-center justify-between gap-3 group cursor-pointer shadow-md">
            <div class="min-w-0">
              <div class="text-xs font-black text-emerald-300 group-hover:text-emerald-200 flex items-center gap-1.5">
                <span>⬇️</span>
                <span>Pull from Cloud (Download)</span>
              </div>
              <div class="text-[10px] text-slate-400 mt-0.5 leading-normal">
                ${isCharSheet ? 'Downloads the latest character from the cloud and refreshes this sheet.' : 'Pulls the latest characters and campaigns from the cloud into the Hub.'}
              </div>
            </div>
            <span class="text-emerald-400 font-mono text-xs shrink-0 group-hover:translate-x-0.5 transition">→</span>
          </button>

          <!-- Buton 2: Buluta Yükle (Gönder) -->
          <button type="button" id="modal-btn-sync-push" class="w-full text-left p-3 rounded-xl bg-slate-900/90 hover:bg-amber-950/50 border border-amber-600/60 hover:border-amber-500 text-white transition duration-150 flex items-center justify-between gap-3 group cursor-pointer shadow-md">
            <div class="min-w-0">
              <div class="text-xs font-black text-amber-300 group-hover:text-amber-200 flex items-center gap-1.5">
                <span>⬆️</span>
                <span>Push to Cloud (Upload)</span>
              </div>
              <div class="text-[10px] text-slate-400 mt-0.5 leading-normal">
                ${isCharSheet ? 'Force-pushes the current character on this screen to the cloud.' : 'Force-writes all local characters to the cloud database.'}
              </div>
            </div>
            <span class="text-amber-400 font-mono text-xs shrink-0 group-hover:translate-x-0.5 transition">→</span>
          </button>

          <!-- Buton 3: Vazgeç (Kapat) -->
          <button type="button" class="w-full mt-1 py-2 px-4 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 font-semibold text-xs border border-slate-700 transition cursor-pointer flex items-center justify-center gap-1.5" data-action="auth:close-sync-modal">
            <span>✕</span>
            <span>Cancel (Make No Changes)</span>
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    // Event Listener'lar
    modal.querySelector('#modal-btn-sync-pull')?.addEventListener('click', () => {
      modal.remove();
      if (typeof window.forceCloudSyncPull === 'function') {
        window.forceCloudSyncPull();
      } else if (typeof window.syncCloudUserHub === 'function') {
        this.getUser().then(u => {
          if (u && typeof window.syncCloudUserHub === 'function') {
            window.syncCloudUserHub(u).then(() => {
              if (typeof window.showHubDiceToast === 'function') {
                window.showHubDiceToast({ title: '⚡ Live Sync', text: 'Hub characters updated from Cloud!', color: 'emerald' });
              }
            });
          }
        });
      }
    });

    modal.querySelector('#modal-btn-sync-push')?.addEventListener('click', () => {
      modal.remove();
      if (typeof window.forceCloudSyncPush === 'function') {
        window.forceCloudSyncPush();
      } else if (typeof window.syncCloudUserHub === 'function') {
        this.getUser().then(u => {
          if (u && typeof window.syncCloudUserHub === 'function') {
            window.syncCloudUserHub(u).then(() => {
              if (typeof window.showHubDiceToast === 'function') {
                window.showHubDiceToast({ title: '⚡ Cloud Backup', text: 'Local characters uploaded to Cloud!', color: 'emerald' });
              }
            });
          }
        });
      }
    });
  },

  // =========================================================================
  // 🏰 ÇOK KULLANICILI KAMPANYA & KARAKTER PAYLAŞIM MOTORU (SUPABASE)
  // =========================================================================

  /**
   * Benzersiz, akılda kalıcı D&D temalı davet kodu üretir (Örn: 'RAVEN-7841')
   */
  generateInviteCode() {
    const words = ['DRAGON', 'RAVEN', 'TIGER', 'EAGLE', 'SHADOW', 'WOLF', 'FROST', 'STORM', 'BLADE', 'SPELL', 'TITAN', 'MYTHIC', 'VALOR', 'FORGE', 'VIPER', 'GRIFFIN'];
    const prefix = words[Math.floor(Math.random() * words.length)];
    const num = Math.floor(1000 + Math.random() * 9000);
    return `${prefix}-${num}`;
  },

  /**
   * Bulutta yeni bir DM kampanyası oluşturur
   */
  async createCloudCampaign({ name, description = '', isDmMode = true }) {
    if (this.isLocalMode()) {
      throw new Error('Please sign in with your Google account to create a cloud campaign.');
    }
    const user = await this.getUser();
    if (!user) throw new Error('Session not found. Please sign in again.');

    const client = this.getClient();
    if (!client) throw new Error('Could not reach the Supabase client.');

    const inviteCode = this.generateInviteCode();

    // 1. campaigns tablosuna ekle
    const { data: campaign, error: campErr } = await client
      .from('campaigns')
      .insert({
        dm_user_id: user.id,
        name: name.trim(),
        description: description.trim(),
        invite_code: inviteCode,
        is_dm_mode: isDmMode
      })
      .select()
      .single();

    if (campErr) throw campErr;

    // 2. DM'i campaign_members tablosuna 'dm' rolüyle ekle
    const { error: memberErr } = await client
      .from('campaign_members')
      .insert({
        campaign_id: campaign.id,
        user_id: user.id,
        role: 'dm'
      });

    if (memberErr) {
      console.warn('Error registering campaign_members (campaign was created):', memberErr);
    }

    return campaign;
  },

  /**
   * Davet kodu ile kampanya bilgilerini ve DM adını sorgular
   */
  async getCampaignByInviteCode(inviteCode) {
    if (!inviteCode) return null;
    const cleanCode = String(inviteCode).toUpperCase().trim();

    const client = this.getClient();
    if (!client) return null;

    const { data, error } = await client
      .from('campaigns')
      .select('id, dm_user_id, name, description, invite_code, is_dm_mode, created_at')
      .eq('invite_code', cleanCode)
      .maybeSingle();

    if (error) {
      console.error('getCampaignByInviteCode error:', error);
      return null;
    }
    return data;
  },

  /**
   * Oyuncunun karakterini davet kodu kullanarak bir kampanyaya bağlar (1 Oyuncu = 1 Aktif Karakter)
   */
  async joinCampaignWithCharacter(inviteCode, characterData) {
    if (this.isLocalMode()) {
      throw new Error('Please sign in with your Google account to join a campaign.');
    }
    const user = await this.getUser();
    if (!user) throw new Error('Not signed in.');

    const campaign = await this.getCampaignByInviteCode(inviteCode);
    if (!campaign) throw new Error(`No active campaign found for invite code "${inviteCode}".`);

    const client = this.getClient();
    const charId = characterData.id || `char_${Date.now()}`;
    const charName = characterData.name || 'Unnamed Hero';
    const curHp = characterData.hp?.current ?? characterData.hp?.max ?? 10;
    const tmpHp = characterData.hp?.temp ?? 0;

    // 1. campaign_members kaydı oluştur / güncelle
    const { error: memberErr } = await client
      .from('campaign_members')
      .upsert({
        campaign_id: campaign.id,
        user_id: user.id,
        role: 'player'
      }, { onConflict: 'campaign_id,user_id' });

    if (memberErr) console.warn('campaign_members upsert warning:', memberErr);

    // 2. Oyuncunun bu kampanyadaki eski karakterlerinin campaign_id'sini null yap (1 oyuncu = 1 aktif karakter kuralı)
    await client
      .from('characters')
      .update({ campaign_id: null })
      .eq('owner_user_id', user.id)
      .eq('campaign_id', campaign.id);

    // 3. Seçilen karakteri kampanyaya bağla
    const { data: charRow, error: charErr } = await client
      .from('characters')
      .upsert({
        id: charId,
        owner_user_id: user.id,
        campaign_id: campaign.id,
        name: charName,
        is_npc: !!characterData.isNpc,
        full_data: characterData,
        current_hp: curHp,
        temp_hp: tmpHp,
        last_player_update_ts: Date.now(),
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' })
      .select()
      .single();

    if (charErr) throw charErr;

    return {
      campaign,
      character: charRow
    };
  },

  /**
   * Karakteri kampanyadan çıkarır (Karakter silinmez, campaign_id = null yapılır)
   */
  async leaveCampaign(campaignId, characterId) {
    const user = await this.getUser();
    if (!user) return false;
    const client = this.getClient();
    if (!client) return false;

    // Karakterin kampanya bağını kopar
    if (characterId) {
      await client
        .from('characters')
        .update({ campaign_id: null })
        .eq('id', characterId);
    }

    // Üyelik tablosundan kaldır
    if (campaignId) {
      await client
        .from('campaign_members')
        .delete()
        .eq('campaign_id', campaignId)
        .eq('user_id', user.id);
    }
    return true;
  },

  /**
   * Lightweight campaign party roster query (Sprint E2.1).
   * Selects ONLY minimal public-safe roster fields (never `*` or `full_data`).
   * Best-effort under RLS: returns [] gracefully if offline or blocked.
   */
  async fetchCampaignRoster(campaignId) {
    if (!campaignId || this.isLocalMode()) return [];
    const client = this.getClient();
    if (!client) return [];
    try {
      const { data, error } = await client
        .from('characters')
        .select('id, name, is_npc')
        .eq('campaign_id', campaignId)
        .order('name', { ascending: true });
      if (error || !Array.isArray(data)) return [];
      return data
        .filter(r => r && r.id)
        .map(r => ({
          charId: String(r.id),
          name: String(r.name || 'Unnamed Hero').slice(0, 60),
          isNpc: Boolean(r.is_npc)
        }));
    } catch (e) {
      return [];
    }
  },

  /**
   * Belirli bir kampanyaya bağlı tüm karakterleri çeker (DM masası için)
   */
  async fetchCampaignCharacters(campaignId) {
    if (!campaignId) return [];
    const client = this.getClient();
    if (!client) return [];

    const { data, error } = await client
      .from('characters')
      .select('*')
      .eq('campaign_id', campaignId)
      .order('updated_at', { ascending: false });

    if (error) {
      console.error('fetchCampaignCharacters error:', error);
      return [];
    }
    return data || [];
  },

  // ── Campaign DB: rule packs shared by a campaign (table campaign_packs, tools/supabase/campaign_packs.sql) ──

  _campaignPackError(error) {
    const code = error && (error.code || '');
    const msg = String((error && error.message) || error || '');
    const missingTable = code === 'PGRST205' || code === '42P01' || (/campaign_packs/.test(msg) && /(does not exist|schema cache|not find)/i.test(msg));
    const err = new Error(missingTable
      ? 'The Campaign DB cloud table is not installed. Run tools/supabase/campaign_packs.sql once in the Supabase SQL Editor.'
      : `Campaign DB cloud error: ${msg || 'unknown error'}`);
    err.missingTable = missingTable;
    err.code = code;
    return err;
  },

  _hubStateError(error) {
    const code = error && (error.code || '');
    const msg = String((error && error.message) || error || '');
    const missingTable = code === 'PGRST205' || code === '42P01' || (/user_hub_state/.test(msg) && /(does not exist|schema cache|not find)/i.test(msg));
    const err = new Error(missingTable
      ? 'The Hub state cloud table is not installed. Run tools/supabase/user_hub_state.sql once in the Supabase SQL Editor.'
      : `Hub state cloud error: ${msg || 'unknown error'}`);
    err.missingTable = missingTable;
    err.code = code;
    return err;
  },

  /**
   * The signed-in user's Hub state row (campaigns with notes, deleted campaign ids), or null when there is none
   * yet, the user is signed out or in local mode. Throws on a read error (err.missingTable before the SQL runs).
   */
  async fetchUserHubState() {
    if (this.isLocalMode()) return null;
    const client = this.getClient();
    const user = await this.getUser();
    if (!client || !user || user.id === 'local_offline_user') return null;
    const { data, error } = await client
      .from('user_hub_state')
      .select('campaigns, deleted_campaign_ids, updated_at')
      .eq('owner_user_id', user.id)
      .maybeSingle();
    if (error) throw this._hubStateError(error);
    if (!data) return null;
    return {
      campaigns: Array.isArray(data.campaigns) ? data.campaigns : [],
      deletedCampaignIds: Array.isArray(data.deleted_campaign_ids) ? data.deleted_campaign_ids : [],
      updatedAt: data.updated_at || null
    };
  },

  /** Writes the signed-in user's Hub state row. Returns false when signed out / local. Throws on error. */
  async upsertUserHubState(campaigns, deletedCampaignIds) {
    if (this.isLocalMode()) return false;
    const client = this.getClient();
    const user = await this.getUser();
    if (!client || !user || user.id === 'local_offline_user') return false;
    const { error } = await client
      .from('user_hub_state')
      .upsert({
        owner_user_id: user.id,
        campaigns: Array.isArray(campaigns) ? campaigns : [],
        deleted_campaign_ids: Array.isArray(deletedCampaignIds) ? deletedCampaignIds : []
      }, { onConflict: 'owner_user_id' });
    if (error) throw this._hubStateError(error);
    return true;
  },

  _isAssistantStateMissingError(error) {
    const code = String(error?.code || '');
    const msg = String(error?.message || '');
    return code === 'PGRST205' || code === '42P01' || code === '42703' ||
      (/user_assistant_state/i.test(msg) && /(does not exist|schema cache|not found)/i.test(msg));
  },

  /**
   * Reads the signed-in user's private assistant state (prefs + scoped histories).
   * Returns null gracefully when signed out, offline, or before user_assistant_state.sql is run.
   */
  async fetchAssistantState() {
    if (this.isLocalMode()) return null;
    const client = this.getClient();
    const user = await this.getUser();
    if (!client || !user || user.id === 'local_offline_user') return null;
    try {
      const { data, error } = await client
        .from('user_assistant_state')
        .select('state, updated_at')
        .eq('owner_user_id', user.id)
        .maybeSingle();
      if (error) {
        if (this._isAssistantStateMissingError(error)) return null;
        console.warn('fetchAssistantState warning:', error);
        return null;
      }
      if (!data || !data.state || typeof data.state !== 'object') return null;
      return {
        state: data.state,
        updatedAt: data.updated_at || null
      };
    } catch (e) {
      console.warn('fetchAssistantState error:', e);
      return null;
    }
  },

  /**
   * Writes the signed-in user's private assistant state (owner-only RLS).
   * Fails silently to localStorage fallback if user_assistant_state.sql has not been run yet.
   */
  async upsertAssistantState(stateObj) {
    if (this.isLocalMode()) return false;
    const client = this.getClient();
    const user = await this.getUser();
    if (!client || !user || user.id === 'local_offline_user') return false;
    if (!stateObj || typeof stateObj !== 'object' || Array.isArray(stateObj)) return false;
    try {
      const { error } = await client
        .from('user_assistant_state')
        .upsert({
          owner_user_id: user.id,
          state: stateObj
        }, { onConflict: 'owner_user_id' });
      if (error) {
        if (this._isAssistantStateMissingError(error)) return false;
        console.warn('upsertAssistantState warning:', error);
        return false;
      }
      return true;
    } catch (e) {
      console.warn('upsertAssistantState error:', e);
      return false;
    }
  },

  /** Packs of a cloud campaign: [{ packId, name, version, entries, updatedAt }]. Throws on a read error. */
  async fetchCampaignPacks(campaignId) {
    const client = this.getClient();
    if (!client || !campaignId) return [];
    const { data, error } = await client
      .from('campaign_packs')
      .select('pack_id, name, version, entries, updated_at')
      .eq('campaign_id', campaignId)
      .order('pack_id', { ascending: true });
    if (error) throw this._campaignPackError(error);
    return (data || []).map(r => ({
      packId: r.pack_id,
      name: r.name || r.pack_id,
      version: Number(r.version) || 1,
      entries: Array.isArray(r.entries) ? r.entries : [],
      updatedAt: r.updated_at || null
    }));
  },

  /** DM only (RLS): inserts or replaces one pack of a cloud campaign. Throws on error. */
  async upsertCampaignPack(campaignId, pack) {
    const client = this.getClient();
    if (!client) throw this._campaignPackError('Supabase client is not available.');
    const { error } = await client
      .from('campaign_packs')
      .upsert({
        campaign_id: campaignId,
        pack_id: pack.packId,
        name: pack.name || pack.packId,
        version: Number(pack.version) || 1,
        entries: pack.entries || []
      }, { onConflict: 'campaign_id,pack_id' });
    if (error) throw this._campaignPackError(error);
    return true;
  },

  /** DM only (RLS): removes one pack from a cloud campaign. Throws on error. */
  async deleteCampaignPack(campaignId, packId) {
    const client = this.getClient();
    if (!client) throw this._campaignPackError('Supabase client is not available.');
    const { error } = await client
      .from('campaign_packs')
      .delete()
      .eq('campaign_id', campaignId)
      .eq('pack_id', packId);
    if (error) throw this._campaignPackError(error);
    return true;
  },

  /** Calls handlePackChange() whenever a pack of the campaign is added, changed or removed (character sheet, phase 3). */
  subscribeCampaignPacks(campaignId, handlePackChange) {
    const client = this.getClient();
    if (!client || !campaignId) return null;
    const key = `packs_${campaignId}`;
    if (this._activeChannels[key]) this.unsubscribeCampaignPacks(campaignId);
    const notify = () => { if (typeof handlePackChange === 'function') handlePackChange(); };
    // Supabase Realtime does not apply filters to DELETE events, so a filtered '*' listener never sees the DM
    // removing a pack. DELETE is heard unfiltered; the handler re-fetches this campaign's packs (RLS-checked),
    // so a delete in another campaign only costs one extra fetch.
    const channel = client.channel(`campaign_packs_${campaignId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'campaign_packs', filter: `campaign_id=eq.${campaignId}` }, notify)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'campaign_packs', filter: `campaign_id=eq.${campaignId}` }, notify)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'campaign_packs' }, notify)
      .subscribe();
    this._activeChannels[key] = channel;
    return channel;
  },

  unsubscribeCampaignPacks(campaignId) {
    const key = `packs_${campaignId}`;
    const channel = this._activeChannels[key];
    if (!channel) return;
    const client = this.getClient();
    if (client) client.removeChannel(channel);
    delete this._activeChannels[key];
  },

  /**
   * DM Yetkisi: Oyuncunun canını doğrudan ve anında bulutta günceller
   */
  async updateCharacterHpAsDm(characterId, currentHp, tempHp = 0) {
    const client = this.getClient();
    if (!client || !characterId) return false;

    const now = Date.now();
    const { error } = await client
      .from('characters')
      .update({
        current_hp: Number(currentHp),
        temp_hp: Number(tempHp),
        last_dm_hp_update_ts: now,
        updated_at: new Date().toISOString()
      })
      .eq('id', characterId);

    if (error) {
      console.error('updateCharacterHpAsDm error:', error);
      this._recordSyncError('Hit Points update', error);
      return false;
    }
    return true;
  },

  /** Keeps the last cloud write error so the sync status window can show it. */
  _recordSyncError(where, error) {
    const e = error || {};
    this._lastSyncError = {
      at: Date.now(),
      where: String(where || 'Cloud sync'),
      message: String(e.message || e.error_description || e || 'Unknown error'),
      code: e.code ? String(e.code) : '',
      details: e.details ? String(e.details) : (e.hint ? String(e.hint) : '')
    };
  },

  /**
   * Oturum Açmış Kullanıcının Karakterini Otomatik Buluta Yedekler (Upsert)
   * Kampanyaya bağlı olmasa bile Google hesabı altında kalıcı olarak saklanır.
   */
  async upsertUserCharacter(characterData) {
    if (this.isLocalMode() || !characterData) return null;
    const user = await this.getUser();
    if (!user || user.id === 'local_offline_user') return null;

    const client = this.getClient();
    if (!client) return null;

    const charId = characterData.id || characterData._hubId || `char_${Date.now()}`;
    characterData.id = charId;
    characterData._hubId = charId;
    const nowIso = new Date().toISOString();
    characterData.lastModified = nowIso;
    characterData._cloudUpdatedAt = nowIso;
    const curHp = characterData.hp?.current ?? characterData.hp?.max ?? 10;
    const tmpHp = characterData.hp?.temp ?? 0;

    const row = {
      id: charId,
      owner_user_id: user.id,
      campaign_id: characterData.cloudCampaignId || null,
      name: characterData.name || 'Unnamed Hero',
      is_npc: !!characterData.isNpc,
      full_data: characterData,
      current_hp: curHp,
      temp_hp: tmpHp,
      last_player_update_ts: Date.now(),
      updated_at: nowIso
    };

    this.updateSyncStatusPill('syncing');

    const { data, error } = await client
      .from('characters')
      .upsert(row, { onConflict: 'id' })
      .select()
      .maybeSingle();

    if (error) {
      console.warn('upsertUserCharacter warning:', error);
      this._recordSyncError('Character save', error);
      this.updateSyncStatusPill('error');
      return null;
    }
    this.updateSyncStatusPill('cloud_synced');
    return data;
  },

  /**
   * Oturum açmış kullanıcının karakterini Supabase veritabanından kalıcı olarak siler
   */
  async deleteCharacter(characterId) {
    if (this.isLocalMode() || !characterId) return false;
    const user = await this.getUser();
    if (!user || user.id === 'local_offline_user') return false;

    const client = this.getClient();
    if (!client) return false;

    const { error } = await client
      .from('characters')
      .delete()
      .eq('id', characterId)
      .eq('owner_user_id', user.id);

    if (error) {
      console.warn('deleteCharacter cloud error:', error);
      return false;
    }
    await this.recordTombstone(characterId);
    return true;
  },

  /**
   * Silinen karakter mezar taşlarını (Tombstone) Supabase user_metadata ve yerel depolamadan çeker
   */
  async fetchTombstones() {
    const local = this.getLocalTombstones();
    if (this.isLocalMode()) return local;

    try {
      const client = this.getClient();
      if (!client) return local;

      const user = await this.getUser();
      if (!user || user.id === 'local_offline_user') return local;

      const cloudList = Array.isArray(user.user_metadata?.deleted_character_ids)
        ? user.user_metadata.deleted_character_ids
        : [];

      const merged = Array.from(new Set([...cloudList, ...local]));
      this.saveLocalTombstones(merged);
      return merged;
    } catch (e) {
      console.warn('fetchTombstones warning:', e);
      return local;
    }
  },

  /**
   * Bir karakter silindiğinde hem yerel hem de bulut user_metadata'ya mezar taşı bırakır
   */
  async recordTombstone(characterId) {
    if (!characterId) return;
    const cleanId = String(characterId).trim();

    // 1. Yerel Mezar Taşı Kaydı
    const local = this.getLocalTombstones();
    if (!local.includes(cleanId)) {
      local.push(cleanId);
      if (local.length > 300) local.shift();
      this.saveLocalTombstones(local);
    }

    if (this.isLocalMode()) return;

    try {
      const client = this.getClient();
      if (!client) return;

      const user = await this.getUser();
      if (!user || user.id === 'local_offline_user') return;

      const currentList = Array.isArray(user.user_metadata?.deleted_character_ids)
        ? user.user_metadata.deleted_character_ids
        : [];

      if (!currentList.includes(cleanId)) {
        currentList.push(cleanId);
        if (currentList.length > 300) currentList.shift();

        await client.auth.updateUser({
          data: {
            deleted_character_ids: currentList
          }
        });
      }
    } catch (e) {
      console.warn('recordTombstone cloud warning:', e);
    }
  },

  getLocalTombstones() {
    try {
      const raw = localStorage.getItem('dnd35_tombstones');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) { if (typeof reportError === 'function') reportError('Local tombstones read', e); }
    return [];
  },

  saveLocalTombstones(list) {
    try {
      localStorage.setItem('dnd35_tombstones', JSON.stringify(list || []));
    } catch (e) {}
  },

  /**
   * Oturum açmış kullanıcının sahip olduğu bir kampanyayı Supabase veritabanından kalıcı olarak siler
   */
  async deleteCampaign(campaignId) {
    if (this.isLocalMode() || !campaignId) return false;
    const user = await this.getUser();
    if (!user || user.id === 'local_offline_user') return false;

    const client = this.getClient();
    if (!client) return false;

    // Kampanyayı sil (dm_user_id kontrolü ile güvenli silme)
    const { error } = await client
      .from('campaigns')
      .delete()
      .eq('id', campaignId)
      .eq('dm_user_id', user.id);

    if (error) {
      console.warn('deleteCampaign cloud error:', error);
      return false;
    }

    // Aktif Realtime kanalı varsa kapat
    if (this._activeChannels && this._activeChannels[campaignId]) {
      this.unsubscribeCampaignRealtime(campaignId);
    }

    return true;
  },

  /**
   * Oturum açmış kullanıcının sahip olduğu tüm karakterleri çeker (Çoklu cihaz senkronizasyonu için)
   */
  async fetchUserCharacters() {
    if (this.isLocalMode()) return [];
    const user = await this.getUser();
    if (!user || user.id === 'local_offline_user') return [];

    const client = this.getClient();
    if (!client) return [];

    const { data, error } = await client
      .from('characters')
      .select('*')
      .eq('owner_user_id', user.id)
      .order('updated_at', { ascending: false });

    if (error) {
      console.warn('fetchUserCharacters error:', error);
      return [];
    }
    return data || [];
  },

  /**
   * Oturum açmış kullanıcının DM'i olduğu tüm bulut kampanyalarını çeker
   */
  async fetchUserCampaigns() {
    if (this.isLocalMode()) return [];
    const user = await this.getUser();
    if (!user || user.id === 'local_offline_user') return [];

    const client = this.getClient();
    if (!client) return [];

    const { data, error } = await client
      .from('campaigns')
      .select('*')
      .eq('dm_user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('fetchUserCampaigns error:', error);
      return [];
    }
    return data || [];
  },

  /**
   * Oyuncu Yetkisi: Kendi karakterinin tam verisini buluta kaydeder
   */
  async saveCharacterDataAsPlayer(characterId, fullData) {
    const client = this.getClient();
    if (!client || !characterId || !fullData) return false;

    const nowIso = new Date().toISOString();
    fullData.lastModified = nowIso;
    fullData._cloudUpdatedAt = nowIso;
    const curHp = fullData.hp?.current ?? 10;
    const tmpHp = fullData.hp?.temp ?? 0;

    const { error } = await client
      .from('characters')
      .update({
        name: fullData.name || 'Unnamed Hero',
        full_data: fullData,
        current_hp: curHp,
        temp_hp: tmpHp,
        last_player_update_ts: Date.now(),
        updated_at: nowIso
      })
      .eq('id', characterId);

    if (error) {
      console.error('saveCharacterDataAsPlayer error:', error);
      return false;
    }
    return true;
  },

  /**
   * DM'in yerel bir kampanyasını tek tıkla Supabase bulutuna taşır
   */
  async migrateLocalCampaignToCloud(localCampaign, localCharacters = []) {
    const user = await this.getUser();
    if (!user || this.isLocalMode()) {
      throw new Error('You must sign in with your Google account before migrating a campaign to the cloud.');
    }

    const cloudCamp = await this.createCloudCampaign({
      name: localCampaign.name || 'Unnamed Campaign',
      description: localCampaign.description || '',
      isDmMode: localCampaign.isDmMode !== false
    });

    const client = this.getClient();

    // Yerel karakterleri / canavarları da buluta aktar
    for (const char of localCharacters) {
      const cId = char.id || `char_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
      try {
        await client.from('characters').insert({
          id: cId,
          owner_user_id: user.id,
          campaign_id: cloudCamp.id,
          name: char.name || 'Canavar/NPC',
          is_npc: char.isNpc !== false,
          full_data: char.fullData || char,
          current_hp: char.hp?.current ?? 10,
          temp_hp: char.hp?.temp ?? 0,
          last_dm_hp_update_ts: Date.now()
        });
      } catch (e) {
        console.warn('Error migrating character to cloud:', char.name, e);
      }
    }

    return cloudCamp;
  },

  /**
   * Realtime WebSocket Dinleyicisi
   * Kampanyadaki karakterlerin HP veya durum değişikliklerini canlı dinler
   */
  subscribeCampaignRealtime(campaignId, { onHpChange, onCharacterUpdate, onCharacterJoined, onCharacterLeft } = {}) {
    const client = this.getClient();
    if (!client || !campaignId) return null;

    // Varsa eski kanalı kapat
    if (this._activeChannels[campaignId]) {
      this.unsubscribeCampaignRealtime(campaignId);
    }

    const channelName = `campaign_sync_${campaignId}`;
    const channel = client.channel(channelName);

    channel
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'characters',
          filter: `campaign_id=eq.${campaignId}`
        },
        (payload) => {
          const { eventType, new: newRow, old: oldRow } = payload;

          if (eventType === 'UPDATE' && newRow) {
            // HP Değişimi kontrolü
            if (oldRow && (oldRow.current_hp !== newRow.current_hp || oldRow.temp_hp !== newRow.temp_hp)) {
              if (typeof onHpChange === 'function') {
                onHpChange({
                  characterId: newRow.id,
                  currentHp: newRow.current_hp,
                  tempHp: newRow.temp_hp,
                  lastDmHpUpdateTs: newRow.last_dm_hp_update_ts,
                  isDmUpdate: newRow.last_dm_hp_update_ts > (oldRow.last_dm_hp_update_ts || 0)
                });
              }
            }

            // Genel karakter güncellemesi
            if (typeof onCharacterUpdate === 'function') {
              onCharacterUpdate(newRow);
            }
          } else if (eventType === 'INSERT' && newRow) {
            if (typeof onCharacterJoined === 'function') {
              onCharacterJoined(newRow);
            }
          } else if (eventType === 'DELETE' && oldRow) {
            if (typeof onCharacterLeft === 'function') {
              onCharacterLeft(oldRow);
            }
          }
        }
      )
      .subscribe((status) => {
        console.log(`Supabase Realtime [${channelName}] status:`, status);
      });

    this._activeChannels[campaignId] = channel;
    return channel;
  },

  unsubscribeCampaignRealtime(campaignId) {
    const channel = this._activeChannels[campaignId];
    if (channel) {
      const client = this.getClient();
      if (client) {
        client.removeChannel(channel);
      }
      delete this._activeChannels[campaignId];
    }
  },

  /**
   * Kullanıcının kendi karakterlerini (bağımsız veya kampanyada fark etmeksizin) canlı dinler
   */
  subscribeUserCharactersRealtime(onCharacterChange) {
    if (this.isLocalMode()) return null;
    const client = this.getClient();
    if (!client) return null;

    const channelName = 'user_characters_sync_channel';
    if (this._activeChannels[channelName]) {
      this.unsubscribeCampaignRealtime(channelName);
    }

    const channel = client.channel(channelName);
    channel
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'characters'
        },
        (payload) => {
          if (typeof onCharacterChange === 'function') {
            onCharacterChange(payload);
          }
        }
      )
      .subscribe((status) => {
        console.log(`Supabase Realtime [${channelName}] status:`, status);
      });

    this._activeChannels[channelName] = channel;
    return channel;
  },

  // ===========================================================================
  // Live Campaign Fast Lane (Realtime Broadcast on private channels — ADR-043 & Sprint E2).
  // Topics: hp:user:<auth user id> (own devices), hp:campaign:<campaign id> (campaign members).
  // Policies: tools/supabase/hp_live_broadcast.sql (authorizes all broadcast events on these topics).
  // ===========================================================================
  _hpLive: { channels: {}, senderId: '', warned: false },
  _CAMPAIGN_LIVE_EVENTS: Object.freeze([
    'hp',
    'campaign_buff',
    'campaign_buff_ack',
    'campaign_buff_revoke',
    'campaign_round',
    'round_ack',
    'round_report',
    'roster_ping',
    'roster_here'
  ]),

  /** Random id for this tab, sent with every live event so a tab can ignore its own echo. */
  getHpLiveSenderId() {
    if (!this._hpLive.senderId) {
      this._hpLive.senderId = 'tab_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
    }
    return this._hpLive.senderId;
  },

  /** Resolves to 'hp:user:<auth user id>', or null in Local Mode / when signed out. */
  async getHpLiveUserTopic() {
    if (this.isLocalMode()) return null;
    const user = await this.getUser();
    if (!user || !user.id || user.id === 'local_offline_user') return null;
    return `hp:user:${user.id}`;
  },

  getHpLiveCampaignTopic(campaignId) {
    return campaignId ? `hp:campaign:${campaignId}` : null;
  },

  _warnHpLiveOnce(topic, reason, err) {
    if (this._hpLive.warned) return;
    this._hpLive.warned = true;
    const msg = `Live Campaign channel unavailable (${topic}: ${reason}); using the regular cloud save path.`;
    if (typeof reportError === 'function') {
      try { reportError('supabase_auth:joinCampaignLive', new Error(msg + (err && err.message ? ` ${err.message}` : ''))); return; } catch (e) { /* fall through */ }
    }
    console.warn(msg, err || '');
  },

  /**
   * Joins a private campaign/user live topic once (idempotent per topic) and binds a whitelist of
   * broadcast events. Subsequent calls on the same topic merge handlers without resubscribing.
   * Resolves to true when subscribed, false when unavailable.
   */
  joinCampaignLive(topic, handlersByEvent = {}) {
    if (!topic || this.isLocalMode()) return Promise.resolve(false);
    const channels = this._hpLive.channels;
    const existing = channels[topic];
    const validHandlers = {};
    this._CAMPAIGN_LIVE_EVENTS.forEach(evName => {
      if (typeof handlersByEvent[evName] === 'function') validHandlers[evName] = handlersByEvent[evName];
    });
    if (existing) {
      Object.assign(existing.handlers, validHandlers);
      return existing.ready;
    }
    const client = this.getClient();
    if (!client || typeof client.channel !== 'function') return Promise.resolve(false);

    const entry = { handlers: validHandlers, channel: null, subscribed: false, failed: false, ready: null };
    channels[topic] = entry;
    entry.ready = (async () => {
      try {
        if (client.realtime && typeof client.realtime.setAuth === 'function') await client.realtime.setAuth();
      } catch (authErr) { /* the join below reports the failure */ }
      if (entry.failed || channels[topic] !== entry) return false;
      return new Promise((resolve) => {
        let settled = false;
        const settle = (ok, reason, err) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (!ok) {
            entry.failed = true;
            entry.subscribed = false;
            this._warnHpLiveOnce(topic, reason, err);
            try { client.removeChannel(entry.channel); } catch (e) { /* already closed */ }
          }
          resolve(ok);
        };
        const timer = setTimeout(() => settle(false, 'TIMED_OUT'), 10000);
        try {
          const channel = client.channel(topic, { config: { private: true, broadcast: { self: false } } });
          entry.channel = channel;
          const eventsToBind = String(topic).startsWith('hp:campaign:')
            ? this._CAMPAIGN_LIVE_EVENTS
            : ['hp', 'campaign_round', 'round_ack', 'round_report'];
          eventsToBind.forEach(evName => {
            channel.on('broadcast', { event: evName }, (msg) => {
              const p = msg && msg.payload;
              if (!p || typeof p !== 'object' || p.senderId === this.getHpLiveSenderId()) return;
              const fn = entry.handlers[evName];
              if (typeof fn !== 'function') return;
              try { fn(p, topic, evName); } catch (hErr) { console.warn(`Live Campaign (${evName}) handler error:`, hErr); }
            });
          });
          channel.subscribe((status, err) => {
            if (status === 'SUBSCRIBED') {
              entry.subscribed = true;
              settle(true);
            } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
              entry.subscribed = false;
              settle(false, status, err);
            }
          });
        } catch (subErr) {
          settle(false, 'SUBSCRIBE_FAILED', subErr);
        }
      });
    })();
    return entry.ready;
  },

  /**
   * Sends a whitelisted broadcast event on a joined topic.
   * Returns 'sent' | 'queued' | 'offline'.
   */
  sendCampaignEvent(topic, event, payload) {
    if (!topic || !payload || !this._CAMPAIGN_LIVE_EVENTS.includes(event)) return 'offline';
    const entry = this._hpLive.channels[topic];
    if (!entry || entry.failed) return 'offline';
    const body = Object.assign({}, payload, { senderId: this.getHpLiveSenderId() });
    const doSend = () => {
      if (!entry.subscribed || !entry.channel) return false;
      try {
        const res = entry.channel.send({ type: 'broadcast', event, payload: body });
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch (e) {
        return false;
      }
      return true;
    };
    if (entry.subscribed) return doSend() ? 'sent' : 'offline';
    if (entry.ready && typeof entry.ready.then === 'function') {
      entry.ready.then(ok => { if (ok) doSend(); }, () => {});
      return 'queued';
    }
    return 'offline';
  },

  /** Backward-compatible thin wrapper for Live Hit Points (keeps hub.html untouched). */
  joinHpLive(topic, onEvent) {
    return this.joinCampaignLive(topic, typeof onEvent === 'function' ? { hp: onEvent } : {});
  },

  leaveHpLive(topic) {
    const entry = topic && this._hpLive.channels[topic];
    if (!entry) return;
    delete this._hpLive.channels[topic];
    entry.failed = true;
    entry.subscribed = false;
    const client = this.getClient();
    if (client && entry.channel) {
      try { client.removeChannel(entry.channel); } catch (e) { /* already closed */ }
    }
  },

  /** Backward-compatible thin wrapper for Live Hit Points broadcast. */
  sendHpLive(topic, payload) {
    return this.sendCampaignEvent(topic, 'hp', payload) !== 'offline';
  }
};

window.SupabaseAuth = SupabaseAuth;

(function registerAuthActions() {
  const handleSignOut = () => SupabaseAuth.signOut();
  const handleCloseSyncModal = () => document.getElementById('cloud-sync-management-modal')?.remove();

  if (window.Actions && typeof window.Actions.register === 'function') {
    const actionsApi = window.Actions;
    actionsApi.register('auth:sign-out', handleSignOut);
    actionsApi.register('auth:close-sync-modal', handleCloseSyncModal);
  } else {
    document.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('[data-action]');
      if (!btn || btn.disabled) return;
      const act = btn.dataset.action;
      if (act === 'auth:sign-out') handleSignOut();
      else if (act === 'auth:close-sync-modal') handleCloseSyncModal();
    });
  }
})();
