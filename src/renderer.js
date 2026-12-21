const $ = id => document.getElementById(id);
let activeInstance = null;
let manifest = null;
let marketSource = 'modrinth';
let searchResults = [];
function toast(msg) { const el=$('toast'); el.textContent=msg; el.classList.add('show'); setTimeout(()=>el.classList.remove('show'),3200); }
async function loadVersions(){
  try { manifest=await window.kyxel.listVersions(); const sel=$('versionSelect'); sel.innerHTML='';
    const releases=manifest.versions;
    for(const v of releases){const o=document.createElement('option');o.value=v.id;o.textContent=`${v.id}  ·  ${v.type.toUpperCase()}`+(v.id===manifest.latest.release?'  ·  ÚLTIMA':'');sel.appendChild(o);}
    $('versionCount').textContent=`${manifest.versions.length} versiones disponibles · Última ${manifest.latest.release}`;
  } catch(e){$('versionSelect').innerHTML='<option>Error al cargar versiones</option>';toast('No se pudo conectar con el catálogo de Minecraft.');}
}
$('ram').addEventListener('input',e=>$('ramValue').textContent=`${e.target.value} GB`);
$('createBtn').addEventListener('click',async()=>{const version=$('versionSelect').value;const loader=$('loaderSelect').value;if(!version)return toast('Selecciona una versión.');const id=`${version}-${loader}`;try{const r=await window.kyxel.createInstance({id,version,loader});activeInstance=r.id;toast(`Perfil ${id} creado. La descarga e instalación del juego aún está en desarrollo.`);$('modStatus').textContent=`Instancia activa: ${id}`;$('marketNote').textContent=`Perfil activo: ${id}. Los mods se instalarán en su carpeta mods.`;$('marketVersion').value=version;$('marketLoader').value=loader;}catch(e){toast(e.message);}});
$('installBtn').addEventListener('click',()=>$('createBtn').click());
$('importBtn').addEventListener('click',async()=>{if(!activeInstance)return toast('Crea primero una instancia.');try{const r=await window.kyxel.importMods(activeInstance);if(!r.canceled){$('modStatus').textContent=r.message;toast(r.message);}}catch(e){toast('Error importando archivos: '+e.message);}});
$('playBtn').addEventListener('click',async()=>{if(!activeInstance)return toast('Primero crea un perfil de Minecraft.');const btn=$('playBtn');btn.disabled=true;btn.textContent='INICIANDO…';try{const r=await window.kyxel.launch({instanceId:activeInstance,version:$('versionSelect').value,ram:$('ram').value});if(!r.ok)throw new Error(r.error);toast(`Minecraft se está iniciando con ${r.account}.`);}catch(e){toast(e.message);}finally{btn.disabled=false;btn.innerHTML='▶ &nbsp; INICIAR JUEGO';}});
$('accountBtn').addEventListener('click',openSettings);
$('navVersions').addEventListener('click',()=>{$('versionSelect').focus();toast('Catálogo de versiones de Minecraft Java.');});
$('navMods').addEventListener('click',()=>$('marketplace').scrollIntoView({behavior:'smooth',block:'start'}));
$('navInstances').addEventListener('click',()=>{if(activeInstance)window.kyxel.openFolder(activeInstance);else toast('Crea una instancia para abrir su carpeta.');});
loadVersions().then(()=>{const sel=$('marketVersion');sel.innerHTML='';for(const v of manifest.versions.filter(x=>x.type==='release')){const o=document.createElement('option');o.value=v.id;o.textContent=v.id;if(v.id===manifest.latest.release)o.selected=true;sel.appendChild(o);}});
function renderMarketplace(items){
  const root=$('modResults'); root.innerHTML='';
  if(!items.length){root.innerHTML='<div class="empty-market">⌕<b>No se encontraron mods</b><span>Prueba otro nombre o cambia los filtros.</span></div>';return;}
  for(const item of items){
    const card=document.createElement('article');card.className='mod-card';
    if(item.icon){const img=document.createElement('img');img.src=item.icon;img.alt='';img.onerror=()=>img.replaceWith(makePlaceholder());card.appendChild(img);}else card.appendChild(makePlaceholder());
    const info=document.createElement('div');info.className='mod-info';
    const title=document.createElement('b');title.textContent=item.title;
    const desc=document.createElement('p');desc.textContent=item.description||'Sin descripción disponible.';
    const meta=document.createElement('div');meta.className='mod-meta';meta.textContent=`${item.author||'Autor desconocido'} · ${(item.downloads||0).toLocaleString('es-ES')} descargas · ${item.source==='modrinth'?'MODRINTH':'CURSEFORGE'}`;
    info.append(title,desc,meta);card.appendChild(info);
    const btn=document.createElement('button');btn.className='mod-install';btn.textContent='INSTALAR';btn.addEventListener('click',async()=>{
      if(!activeInstance)return toast('Crea primero una instancia desde el panel de juego.');
      btn.disabled=true;btn.textContent='…';
      try{const r=await window.kyxel.installMod({source:item.source,projectId:item.id,instanceId:activeInstance});toast(r.exists?`${r.fileName} ya estaba instalado.`:`Instalado: ${r.fileName}`);btn.textContent=r.exists?'INSTALADO':'LISTO';}
      catch(e){toast(e.message);btn.disabled=false;btn.textContent='INSTALAR';}
    });card.appendChild(btn);root.appendChild(card);
  }
}
function makePlaceholder(){const el=document.createElement('div');el.className='mod-placeholder';el.textContent='⬡';return el;}
async function searchMarketplace(){
  const query=$('modSearch').value.trim();if(!query)return toast('Escribe el nombre de un mod.');
  $('modResults').innerHTML='<div class="market-busy">BUSCANDO EN EL CATÁLOGO…</div>';
  $('marketNote').textContent=marketSource==='modrinth'?'Conectando con la API pública de Modrinth…':'Conectando con CurseForge…';
  try{searchResults=await window.kyxel.searchMods({source:marketSource,query,gameVersion:$('marketVersion').value,loader:$('marketLoader').value});renderMarketplace(searchResults);$('marketNote').textContent=`${searchResults.length} resultado(s) · ${marketSource==='modrinth'?'Modrinth':'CurseForge'} · perfil ${activeInstance||'sin seleccionar'}.`;}
  catch(e){$('modResults').innerHTML=`<div class="market-error">${e.message}</div>`;$('marketNote').textContent='No se pudo completar la búsqueda.';}
}
document.querySelectorAll('.source').forEach(btn=>btn.addEventListener('click',()=>{
  marketSource=btn.dataset.source;document.querySelectorAll('.source').forEach(x=>x.classList.toggle('active',x===btn));
  $('marketNote').textContent=marketSource==='modrinth'?'Modrinth usa su catálogo público.':'CurseForge requiere una API key oficial de desarrollador.';
}));
$('searchModsBtn').addEventListener('click',searchMarketplace);
$('modSearch').addEventListener('keydown',e=>{if(e.key==='Enter')searchMarketplace();});
$('cfKeyBtn').addEventListener('click',async()=>{
  const status=await window.kyxel.curseForgeKeyStatus();
  const key=prompt(status.configured?'Introduce la nueva API key de CurseForge (deja vacío para cancelar):':'Pega tu API key oficial de CurseForge. Se guardará cifrada en Windows:');
  if(!key)return;
  try{await window.kyxel.setCurseForgeKey(key);toast('API key de CurseForge guardada de forma cifrada.');}catch(e){toast(e.message);}
});
const keyButton=$('cfKeyBtn');window.kyxel.curseForgeKeyStatus().then(s=>{if(s.configured)keyButton.textContent='✓ API KEY';}).catch(()=>{});



// Centro de cuentas y servicios
function setServiceState(id, value) {
  const el = $(id); if (!el) return;
  el.textContent = value === 'online' ? 'EN LÍNEA' : value === 'needs-key' ? 'REQUIERE API KEY' : value.toUpperCase();
  el.classList.toggle('ok', value === 'online'); el.classList.toggle('warn', value !== 'online');
}
async function refreshAccountStatus() {
  try {
    const status = await window.kyxel.authStatus();
    $('authState').textContent = status.connected
      ? `Conectada: ${status.account.name} · Minecraft Java verificado`
      : status.lastError
        ? `Último error en ${status.lastError.stage}: ${status.lastError.message}`
        : 'No hay una cuenta conectada.';
    $('sidebarPlayer').textContent = status.connected ? status.account.name : 'Jugador';
    $('sidebarAccount').textContent = status.connected ? 'Minecraft Java conectado' : 'Cuenta sin conectar';
    $('accountBtn').textContent = status.connected ? `✓ ${status.account.name}` : '＋ Conectar Microsoft';
    $('microsoftLogin').textContent = status.connected ? 'Cuenta conectada' : 'Conectar Microsoft';
    $('microsoftLogin').disabled = status.connected;
  } catch (e) { $('authState').textContent = e.message; }
}
async function openSettings() {
  $('accountModal').classList.add('open'); $('accountModal').setAttribute('aria-hidden','false');
  try {
    const cfg = await window.kyxel.getSettings();
    $('clientIdInput').value = cfg.clientId || '';
    $('cfState').textContent = cfg.curseForgeConfigured ? 'API Key guardada cifrada en Windows.' : 'No configurada.';
    if (!cfg.secureStorage) toast('Advertencia: el almacén seguro de Windows no está disponible.');
  } catch(e) { toast(e.message); }
  await refreshAccountStatus();
}
function closeSettings() { $('accountModal').classList.remove('open'); $('accountModal').setAttribute('aria-hidden','true'); }
$('closeSettings').addEventListener('click',closeSettings);
$('accountModal').addEventListener('click',e=>{if(e.target===$('accountModal'))closeSettings();});
$('saveClientId').addEventListener('click',async()=>{try{await window.kyxel.setClientId($('clientIdInput').value);toast('Microsoft Client ID guardado.');}catch(e){toast(e.message);}});
$('microsoftLogin').addEventListener('click',async()=>{
  const btn=$('microsoftLogin'); btn.disabled=true; btn.textContent='ABRIENDO MICROSOFT…';
  $('authState').textContent='Completa el inicio de sesión en el navegador que se abrió.';
  try { const result=await window.kyxel.loginMicrosoft(); $('authState').textContent=`Conectada: ${result.account.name} · Minecraft Java verificado`;
    $('sidebarPlayer').textContent=result.account.name; $('sidebarAccount').textContent='Minecraft Java conectado'; $('accountBtn').textContent=`✓ ${result.account.name}`;
    toast(`Cuenta ${result.account.name} conectada correctamente.`);
  } catch(e) {
    $('authState').textContent = `Error de autenticación: ${e.message}`;
    toast(`No se pudo conectar: ${e.message}`);
  }
  finally {
    const current = await window.kyxel.authStatus().catch(() => ({connected:false}));
    if (current.connected) await refreshAccountStatus();
    else if (current.lastError) $('authState').textContent = `Error en ${current.lastError.stage}: ${current.lastError.message}`;
    btn.disabled = !!current.connected;
    btn.textContent = current.connected ? 'Cuenta conectada' : 'Conectar Microsoft';
  }
});
$('logoutMicrosoft').addEventListener('click',async()=>{try{await window.kyxel.logoutMicrosoft();await refreshAccountStatus();toast('Cuenta desconectada de Kyxel Launcher.');}catch(e){toast(e.message);}});
$('saveCfKey').addEventListener('click',async()=>{const key=$('cfKeyInput').value.trim();if(!key)return toast('Pega primero tu API Key de CurseForge.');try{await window.kyxel.setCurseForgeKey(key);$('cfKeyInput').value='';$('cfState').textContent='API Key guardada cifrada en Windows.';toast('API Key de CurseForge guardada de forma segura.');}catch(e){toast(e.message);}});
$('checkServices').addEventListener('click',async()=>{toast('Comprobando servicios…');try{const s=await window.kyxel.checkServices();setServiceState('modrinthState',s.modrinth);setServiceState('curseforgeState',s.curseforge);setServiceState('minecraftStateBadge',s.minecraft);$('minecraftState').textContent='Catálogo oficial de versiones';}catch(e){toast(e.message);}});
refreshAccountStatus();
