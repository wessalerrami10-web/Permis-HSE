/* ============================================================
   PERMIS DE SECURITE — SMURFIT WESTROCK
   script.js — version complète avec EmailJS + PWA
   ============================================================ */

'use strict';


/* ============================================================
   CONFIGURATION EMAILJS
   ============================================================
   ETAPE : Va sur https://www.emailjs.com et crée un compte gratuit.
   Puis remplace les 3 valeurs ci-dessous par les tiennes.
   ============================================================ */
const EMAILJS_CONFIG = {
  publicKey:  'REMPLACE_PAR_TA_PUBLIC_KEY',   // Dashboard EmailJS → Account → Public Key
  serviceId:  'REMPLACE_PAR_TON_SERVICE_ID',  // Email Services → ton service Outlook
  templateId: 'REMPLACE_PAR_TON_TEMPLATE_ID' // Email Templates → ton template
};

// Email destinataire fixe
const DESTINATAIRE = 'wessal.errami@smurfitwestrock.ma';


/* ============================================================
   CONFIGURATION DES TYPES DE PERMIS
   ============================================================ */
const TYPE_CONFIG = {
  fire: {
    label:    'Permis de Feu',
    icon:     '🔥',
    prefix:   'PTF',
    color:    'fire',
    badge:    'badge-fire',
    pdfColor: [230, 62, 47]
  },
  height: {
    label:    'Travaux en Hauteur',
    icon:     '🧗',
    prefix:   'PTH',
    color:    'height',
    badge:    'badge-height',
    pdfColor: [26, 111, 191]
  },
  confined: {
    label:    'Espace Confiné',
    icon:     '🕳️',
    prefix:   'PEC',
    color:    'confined',
    badge:    'badge-confined',
    pdfColor: [45, 122, 69]
  }
};


/* ============================================================
   ETAT GLOBAL
   ============================================================ */
let currentType      = null;
let currentPermitNum = '';
let lastPermitData   = {};   // Stocke les données du dernier permis pour renvoi email
let archive          = JSON.parse(localStorage.getItem('permits') || '[]');
let swRegistration   = null; // Référence au service worker
let deferredPrompt   = null; // Prompt d'installation PWA


/* ============================================================
   INITIALISATION AU CHARGEMENT
   ============================================================ */
document.addEventListener('DOMContentLoaded', () => {

  // Compteur archive
  document.getElementById('archive-count').textContent = archive.length;

  // Init EmailJS
  if (EMAILJS_CONFIG.publicKey !== 'REMPLACE_PAR_TA_PUBLIC_KEY') {
    emailjs.init(EMAILJS_CONFIG.publicKey);
    console.log('[EmailJS] Initialisé');
  } else {
    console.warn('[EmailJS] Clés non configurées — les emails ne seront pas envoyés');
  }

  // Enregistrement du Service Worker (PWA)
  registerServiceWorker();

  // Gestion du prompt d'installation PWA
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferredPrompt = e;
    // Affiche le bandeau d'installation si pas déjà installé
    if (!localStorage.getItem('pwa-installed')) {
      document.getElementById('install-banner').style.display = 'block';
    }
  });

  // Détecte quand l'app est installée
  window.addEventListener('appinstalled', () => {
    localStorage.setItem('pwa-installed', 'true');
    document.getElementById('install-banner').style.display = 'none';
    deferredPrompt = null;
    console.log('[PWA] Application installée avec succès');
  });

});


/* ============================================================
   SERVICE WORKER — Mises à jour automatiques
   ============================================================ */
async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;

  try {
    swRegistration = await navigator.serviceWorker.register('/service-worker.js');
    console.log('[SW] Enregistré :', swRegistration.scope);

    // Vérifie les mises à jour toutes les 30 minutes
    setInterval(() => swRegistration.update(), 30 * 60 * 1000);

    // Détecte quand une nouvelle version est prête
    swRegistration.addEventListener('updatefound', () => {
      const newWorker = swRegistration.installing;
      newWorker.addEventListener('statechange', () => {
        if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
          // Nouvelle version disponible → affiche le bandeau
          document.getElementById('update-banner').style.display = 'block';
        }
      });
    });

  } catch (err) {
    console.error('[SW] Erreur enregistrement :', err);
  }
}

/** Applique la mise à jour et recharge la page */
function applyUpdate() {
  if (swRegistration && swRegistration.waiting) {
    swRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
  }
  window.location.reload();
}


/* ============================================================
   INSTALLATION PWA
   ============================================================ */
async function installApp() {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  console.log('[PWA] Choix utilisateur :', outcome);
  deferredPrompt = null;
  document.getElementById('install-banner').style.display = 'none';
}

function dismissInstall() {
  document.getElementById('install-banner').style.display = 'none';
  localStorage.setItem('pwa-dismissed', 'true');
}


/* ============================================================
   NAVIGATION
   ============================================================ */
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  window.scrollTo(0, 0);
}

function goHome() {
  document.getElementById('archive-count').textContent = archive.length;
  showScreen('home');
}

function showArchive() {
  renderArchive();
  showScreen('archive-screen');
}

function openPermit(type) {
  currentType      = type;
  const cfg        = TYPE_CONFIG[type];
  currentPermitNum = genNum(cfg.prefix);

  document.getElementById('form-title').textContent = cfg.label;
  document.getElementById('form-num').textContent   = `N° ${currentPermitNum}`;
  document.getElementById('form-header').className  = `form-header ${cfg.color}`;
  document.getElementById('submit-btn').className   = `submit-btn ${cfg.color}`;

  // Schéma hauteur
  document.getElementById('schema-hauteur').style.display =
    (type === 'height') ? 'block' : 'none';

  // Construire le formulaire
  const body = document.getElementById('form-body');
  if (type === 'fire')     body.innerHTML = buildFireForm();
  if (type === 'height')   body.innerHTML = buildHeightForm();
  if (type === 'confined') body.innerHTML = buildConfinedForm();

  showScreen('form-screen');
}


/* ============================================================
   UTILITAIRES
   ============================================================ */
function genNum(prefix) {
  const year  = new Date().getFullYear();
  const count = archive.filter(p => p.type === currentType).length + 1;
  return `${prefix}-${year}-${String(count).padStart(3, '0')}`;
}

function getVal(id) {
  const el = document.getElementById(id);
  return el ? el.value.trim() : '';
}

function getRadio(grp) {
  const sel = document.querySelector(
    `[data-grp="${grp}"].sel-oui, [data-grp="${grp}"].sel-non, [data-grp="${grp}"].sel-na`
  );
  return sel ? sel.dataset.val : '—';
}

function getChecks() {
  const items = [];
  document.querySelectorAll('.checklist-item').forEach(item => {
    const checked = item.querySelector('.check-circle.checked');
    const label   = item.querySelector('.checklist-label').textContent.trim();
    items.push({ checked: !!checked, label });
  });
  return items;
}

function getChecksText() {
  return getChecks()
    .map(i => `${i.checked ? '✅' : '☐'} ${i.label}`)
    .join('\n');
}

function toggleCheck(el) {
  const circle  = el.querySelector('.check-circle');
  const checked = circle.classList.contains('checked');
  circle.classList.toggle('checked', !checked);
  circle.textContent = checked ? '' : '✓';
}

function selectRadio(el, grp, val) {
  document.querySelectorAll(`[data-grp="${grp}"]`).forEach(b =>
    b.classList.remove('sel-oui', 'sel-non', 'sel-na')
  );
  if      (val === 'OUI') el.classList.add('sel-oui');
  else if (val === 'NON') el.classList.add('sel-non');
  else                    el.classList.add('sel-na');
}


/* ============================================================
   SOUMISSION DU FORMULAIRE
   ============================================================ */
async function submitPermit() {
  const cfg     = TYPE_CONFIG[currentType];
  const now     = new Date();
  const dateStr = now.toLocaleDateString('fr-FR', {
    day: '2-digit', month: 'long', year: 'numeric'
  });
  const heureStr = now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

  // Collecte les données du formulaire selon le type
  lastPermitData = collectFormData();

  // Archive
  const record = {
    id:        currentPermitNum,
    type:      currentType,
    label:     cfg.label,
    icon:      cfg.icon,
    date:      dateStr,
    timestamp: now.toISOString(),
    badge:     cfg.badge
  };
  archive.unshift(record);
  localStorage.setItem('permits', JSON.stringify(archive));

  // Affiche l'écran succès
  document.getElementById('success-num').textContent  = currentPermitNum;
  document.getElementById('success-date').textContent = `Validé le ${dateStr} à ${heureStr}`;
  document.getElementById('email-status').style.display = 'none';
  showScreen('success-screen');

  // Envoi email automatique
  await sendNotificationEmail(cfg, dateStr, heureStr);
}

/** Collecte toutes les données du formulaire courant */
function collectFormData() {
  if (currentType === 'fire') {
    return {
      nom:        getVal('f_nom'),
      service:    getVal('f_service'),
      executant:  getVal('f_executant'),
      watchman:   getVal('f_watchman'),
      date:       getVal('f_date'),
      duree:      getVal('f_duree'),
      hdebut:     getVal('f_hdebut'),
      hfin:       getVal('f_hfin'),
      lieu:       getVal('f_lieu'),
      desc:       getVal('f_desc'),
      autorise:   getRadio('auth'),
      valid_du:   getVal('f_valid_du'),
      valid_au:   getVal('f_valid_au'),
      sig_watch:  getVal('f_sig_watch'),
      sig_exec:   getVal('f_sig_exec'),
      sig_auth:   getVal('f_sig_auth'),
      checks:     getChecksText()
    };
  }
  if (currentType === 'height') {
    return {
      lieu:         getVal('h_lieu'),
      date:         getVal('h_date'),
      responsable:  getVal('h_responsable'),
      entreprise:   getVal('h_entreprise'),
      dept:         getVal('h_dept'),
      hdebut:       getVal('h_hdebut'),
      hfin:         getVal('h_hfin'),
      desc:         getVal('h_desc'),
      autorise:     getRadio('hauth'),
      respect:      getRadio('hrespect'),
      hse:          getVal('h_hse'),
      commentaires: getVal('h_commentaires'),
      checks:       getChecksText()
    };
  }
  if (currentType === 'confined') {
    return {
      lieu:          getVal('c_lieu'),
      date:          getVal('c_date'),
      responsable:   getVal('c_responsable'),
      entreprise:    getVal('c_entreprise'),
      hdebut:        getVal('c_hdebut'),
      hfin:          getVal('c_hfin'),
      desc:          getVal('c_desc'),
      autorise:      getRadio('cauth'),
      urgence:       getVal('c_urgence'),
      rassemblement: getVal('c_rassemblement'),
      hse:           getVal('c_hse'),
      exec:          getVal('c_exec'),
      commentaires:  getVal('c_commentaires'),
      checks:        getChecksText()
    };
  }
  return {};
}


/* ============================================================
   ENVOI EMAIL — EMAILJS
   ============================================================ */
async function sendNotificationEmail(cfg, dateStr, heureStr) {

  // Si EmailJS pas configuré → skip silencieusement
  if (EMAILJS_CONFIG.publicKey === 'REMPLACE_PAR_TA_PUBLIC_KEY') {
    // message caché
    return;
  }

  // Affiche le spinner
  const spinner = document.getElementById('email-sending');
  spinner.style.display = 'flex';

  // Prépare les variables du template EmailJS
  // Ces noms doivent correspondre aux {{variables}} dans ton template EmailJS
  const templateParams = {
    to_email:      DESTINATAIRE,
    to_name:       'Wessal Errami',
    permit_num:    currentPermitNum,
    permit_type:   cfg.label,
    permit_icon:   cfg.icon,
    permit_date:   dateStr,
    permit_heure:  heureStr,
    permit_lieu:   lastPermitData.lieu || '—',
    permit_responsable: lastPermitData.responsable || lastPermitData.nom || '—',
    permit_desc:   lastPermitData.desc || '—',
    permit_autorise: lastPermitData.autorise || '—',
    permit_checks: lastPermitData.checks || '—',
    app_url:       window.location.origin
  };

  try {
    await emailjs.send(
      EMAILJS_CONFIG.serviceId,
      EMAILJS_CONFIG.templateId,
      templateParams
    );
    spinner.style.display = 'none';
    showEmailStatus(`✅ Notification envoyée à ${DESTINATAIRE}`, 'ok');
    console.log('[EmailJS] Email envoyé avec succès');

  } catch (err) {
    spinner.style.display = 'none';
    showEmailStatus(`❌ Erreur envoi email : ${err.text || err.message || 'Vérifiez la configuration EmailJS'}`, 'err');
    console.error('[EmailJS] Erreur :', err);
  }
}

/** Affiche le message de statut email */
function showEmailStatus(msg, type) {
  const el = document.getElementById('email-status');
  el.textContent  = msg;
  el.className    = `email-status ${type}`;
  el.style.display = 'block';
}

/** Renvoi manuel de l'email */
async function resendEmail() {
  const cfg = TYPE_CONFIG[currentType];
  const now = new Date();
  await sendNotificationEmail(
    cfg,
    now.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }),
    now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  );
}


/* ============================================================
   GENERATION PDF
   ============================================================ */
function downloadPDF() {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const cfg = TYPE_CONFIG[currentType];
  const W   = 210;
  const M   = 15;
  const col = cfg.pdfColor;

  // En-tête coloré
  doc.setFillColor(...col);
  doc.rect(0, 0, W, 40, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(cfg.label.toUpperCase(), M, 16);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`N° ${currentPermitNum}`, M, 25);
  doc.text(
    `Smurfit Westrock HSE — Généré le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR', { hour:'2-digit', minute:'2-digit' })}`,
    M, 32
  );

  doc.setTextColor(30, 30, 30);
  let y = 50;

  function checkPage() {
    if (y > 272) { doc.addPage(); y = 20; }
  }

  function pdfSection(title) {
    checkPage();
    doc.setFillColor(...col);
    doc.rect(M, y, W - M * 2, 8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(title, M + 3, y + 5.5);
    doc.setTextColor(30, 30, 30);
    y += 12;
  }

  function pdfField(label, value) {
    checkPage();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(120, 120, 120);
    doc.text(label.toUpperCase(), M, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(30, 30, 30);
    const lines = doc.splitTextToSize(value || '—', W - M * 2);
    doc.text(lines, M, y + 5);
    y += 6 + lines.length * 5;
    checkPage();
  }

  function pdfChecks() {
    getChecks().forEach(item => {
      checkPage();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      if (item.checked) {
        doc.setTextColor(16, 185, 129);
        doc.text('✓', M, y);
      } else {
        doc.setTextColor(180, 180, 180);
        doc.text('□', M, y);
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(40, 40, 40);
      const lines = doc.splitTextToSize(item.label, W - M * 2 - 8);
      doc.text(lines, M + 6, y);
      y += lines.length * 5 + 2;
    });
  }

  // Contenu selon type
  const d = lastPermitData;

  if (currentType === 'fire') {
    pdfSection('DEMANDEUR / DÉPARTEMENT');
    pdfField('Nom et Prénom',  d.nom);
    pdfField('Service',        d.service);
    pdfField('Exécutant',      d.executant);
    pdfField('Watch man',      d.watchman);
    pdfSection('DATES ET DURÉE');
    pdfField('Date',           d.date);
    pdfField('Durée',          d.duree);
    pdfField('Heures',         `${d.hdebut} → ${d.hfin}`);
    pdfSection('DESCRIPTION DES TRAVAUX');
    pdfField('Lieu',           d.lieu);
    pdfField('Description',    d.desc);
    pdfField('Travail autorisé', d.autorise);
    pdfField('Validité',       `Du ${d.valid_du} au ${d.valid_au}`);
    pdfSection('MESURES DE PRÉVENTION');
    pdfChecks();
    pdfSection('SIGNATURES');
    pdfField('Watch man',      d.sig_watch);
    pdfField('Exécutant',      d.sig_exec);
    pdfField('Autorisé par',   d.sig_auth);
  }

  if (currentType === 'height') {
    pdfSection('IDENTIFICATION');
    pdfField('Lieu',           d.lieu);
    pdfField('Date',           d.date);
    pdfField('Responsable',    d.responsable);
    pdfField('Entreprise',     d.entreprise);
    pdfField('Département',    d.dept);
    pdfField('Heures',         `${d.hdebut} → ${d.hfin}`);
    pdfField('Description',    d.desc);
    pdfSection('EPI & ÉQUIPEMENTS VÉRIFIÉS');
    pdfChecks();
    pdfSection('AUTORISATION');
    pdfField('Travail autorisé',        d.autorise);
    pdfField('Respect des conditions',  d.respect);
    pdfField('Responsable HSE',         d.hse);
    pdfField('Commentaires',            d.commentaires);
  }

  if (currentType === 'confined') {
    pdfSection('IDENTIFICATION');
    pdfField('Lieu / Zone',    d.lieu);
    pdfField('Date',           d.date);
    pdfField('Responsable',    d.responsable);
    pdfField('Entreprise',     d.entreprise);
    pdfField('Heures',         `${d.hdebut} → ${d.hfin}`);
    pdfField('Description',    d.desc);
    pdfSection('EPI & VÉRIFICATIONS');
    pdfChecks();
    pdfSection('MESURES D\'URGENCE');
    pdfField('N° urgence',          d.urgence);
    pdfField('Point rassemblement', d.rassemblement);
    pdfSection('AUTORISATION');
    pdfField('Travail autorisé',    d.autorise);
    pdfField('Responsable HSE',     d.hse);
    pdfField('Exécutant',           d.exec);
    pdfField('Commentaires',        d.commentaires);
  }

  // Pied de page sur toutes les pages
  const nbPages = doc.internal.getNumberOfPages();
  for (let i = 1; i <= nbPages; i++) {
    doc.setPage(i);
    doc.setFillColor(240, 240, 240);
    doc.rect(0, 285, W, 12, 'F');
    doc.setTextColor(140, 140, 140);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(
      `${currentPermitNum} — Smurfit Westrock HSE — Document officiel — Page ${i}/${nbPages}`,
      M, 292
    );
  }

  // Detection mobile Android / iPhone
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  if (isMobile) {
    // Sur mobile : genere le PDF en base64
    const pdfBase64 = doc.output('datauristring');
    const pdfDataUri = pdfBase64;

    // Affiche un panneau de partage en bas de l'ecran
    const overlay = document.createElement('div');
    overlay.id = 'pdf-share-overlay';
    overlay.style.cssText = [
      'position:fixed', 'inset:0', 'background:rgba(0,0,0,0.7)',
      'z-index:99999', 'display:flex', 'align-items:flex-end',
      'justify-content:center', 'padding:0'
    ].join(';');

    overlay.innerHTML = `
      <div style="background:#1F2937;width:100%;max-width:480px;border-radius:20px 20px 0 0;padding:24px 20px 40px;box-shadow:0 -4px 30px rgba(0,0,0,0.5)">
        <div style="width:40px;height:4px;background:rgba(255,255,255,0.2);border-radius:2px;margin:0 auto 20px"></div>
        <div style="font-family:Arial;color:white;font-size:18px;font-weight:bold;margin-bottom:6px;text-align:center">
          📄 PDF Prêt !
        </div>
        <div style="font-family:Arial;color:#9CA3AF;font-size:13px;margin-bottom:24px;text-align:center">
          ${currentPermitNum}.pdf
        </div>

        <a href="${pdfDataUri}" download="${currentPermitNum}.pdf"
           style="display:flex;align-items:center;justify-content:center;gap:10px;background:#10B981;color:white;padding:16px;border-radius:12px;font-family:Arial;font-size:16px;font-weight:bold;text-decoration:none;margin-bottom:12px;width:100%;box-sizing:border-box">
          ⬇️ Télécharger le PDF
        </a>

        <button onclick="
          if(navigator.share){
            fetch('${pdfDataUri}')
            .then(r=>r.blob())
            .then(blob=>{
              const file=new File([blob],'${currentPermitNum}.pdf',{type:'application/pdf'});
              navigator.share({title:'${currentPermitNum}',files:[file]}).catch(()=>{});
            });
          }
          document.getElementById('pdf-share-overlay').remove();
        "
        style="display:flex;align-items:center;justify-content:center;gap:10px;background:rgba(255,255,255,0.1);color:white;padding:16px;border-radius:12px;font-family:Arial;font-size:16px;font-weight:bold;border:1px solid rgba(255,255,255,0.2);margin-bottom:12px;width:100%;cursor:pointer;box-sizing:border-box">
          📤 Partager (WhatsApp, Email...)
        </button>

        <button onclick="document.getElementById('pdf-share-overlay').remove()"
        style="display:flex;align-items:center;justify-content:center;background:transparent;color:#9CA3AF;padding:12px;border-radius:12px;font-family:Arial;font-size:14px;border:none;width:100%;cursor:pointer">
          Annuler
        </button>
      </div>
    `;

    document.body.appendChild(overlay);
    overlay.addEventListener('click', function(e) {
      if (e.target === overlay) overlay.remove();
    });

  } else {
    // Sur PC : telechargement direct
    doc.save(`${currentPermitNum}.pdf`);
  }
}


/* ============================================================
   ARCHIVES — avec suppression individuelle et globale
   ============================================================ */
function renderArchive() {
  const list = document.getElementById('archive-list');

  if (archive.length === 0) {
    list.innerHTML = `
      <div class="empty-archive">
        <div class="icon">📋</div>
        <p>Aucun permis archivé.<br>Créez votre premier permis depuis l'accueil.</p>
      </div>`;
    // Cache le bouton "tout supprimer" si vide
    const btn = document.getElementById('delete-all-btn');
    if (btn) btn.style.display = 'none';
    return;
  }

  // Affiche le bouton "tout supprimer"
  const btn = document.getElementById('delete-all-btn');
  if (btn) btn.style.display = 'flex';

  list.innerHTML = archive.map((p, index) => `
    <div class="archive-item" id="archive-item-${index}">
      <div class="archive-badge ${p.badge}">${p.icon}</div>
      <div class="archive-info">
        <div class="archive-num">${p.id}</div>
        <div class="archive-meta">${p.label} &middot; ${p.date}</div>
      </div>
      <div style="display:flex;align-items:center;gap:8px">
        <div class="archive-status">VALIDÉ</div>
        <button class="delete-item-btn" onclick="deletePermit(${index})" title="Supprimer ce permis">🗑️</button>
      </div>
    </div>
  `).join('');
}

/** Supprime un permis individuel */
function deletePermit(index) {
  const permis = archive[index];
  if (!confirm(`Supprimer le permis ${permis.id} ?\n\nCette action est irréversible.`)) return;

  archive.splice(index, 1);
  localStorage.setItem('permits', JSON.stringify(archive));
  document.getElementById('archive-count').textContent = archive.length;
  renderArchive();
}

/** Supprime tous les permis */
function deleteAllPermits() {
  if (archive.length === 0) return;
  if (!confirm(`Supprimer TOUS les ${archive.length} permis archivés ?\n\nCette action est irréversible.`)) return;

  archive = [];
  localStorage.setItem('permits', JSON.stringify(archive));
  document.getElementById('archive-count').textContent = 0;
  renderArchive();
}


/* ============================================================
   CONSTRUCTEURS DE FORMULAIRE
   ============================================================ */
function sectionHtml(color, title) {
  return `<div class="form-section">
    <div class="section-title">
      <span class="section-dot" style="background:${color}"></span>${title}
    </div>`;
}

function checklistItems(items) {
  return items.map(label => `
    <div class="checklist-item" onclick="toggleCheck(this)">
      <div class="check-circle"></div>
      <div class="checklist-label">${label}</div>
    </div>`).join('');
}

function radioQuestions(questions, prefix) {
  return questions.map((q, i) => `
    <div class="form-field">
      <div class="field-label" style="text-transform:none;letter-spacing:0;font-size:12px;color:#374151;font-weight:500;margin-bottom:8px">
        ${i + 1}. ${q}
      </div>
      <div class="radio-group">
        <div class="radio-btn" onclick="selectRadio(this,'${prefix}${i}','OUI')" data-grp="${prefix}${i}" data-val="OUI">OUI</div>
        <div class="radio-btn" onclick="selectRadio(this,'${prefix}${i}','NON')" data-grp="${prefix}${i}" data-val="NON">NON</div>
        <div class="radio-btn" onclick="selectRadio(this,'${prefix}${i}','N/A')"  data-grp="${prefix}${i}" data-val="N/A">N/A</div>
      </div>
    </div>`).join('');
}

function checkboxGrid(items) {
  return `<div class="checkbox-grid">` +
    items.map(t => `<label class="checkbox-label"><input type="checkbox"> ${t}</label>`).join('') +
    `</div>`;
}


/* ---- FORMULAIRE FEU ---- */
function buildFireForm() {
  return `
  ${sectionHtml('var(--fire)', 'DEMANDEUR / DÉPARTEMENT')}
    <div class="form-field"><div class="field-label">Nom et Prénom</div>
      <input class="field-input" id="f_nom" placeholder="Ex : Jean Dupont"></div>
    <div class="form-field"><div class="field-label">Service / Département</div>
      <input class="field-input" id="f_service" placeholder="Ex : Maintenance"></div>
    <div class="form-field"><div class="field-label">Personne exécutant les travaux</div>
      <input class="field-input" id="f_executant" placeholder="Nom de l'exécutant"></div>
    <div class="form-field"><div class="field-label">Agent sécurité (Watch man)</div>
      <input class="field-input" id="f_watchman" placeholder="Nom du watch man"></div>
  </div>

  ${sectionHtml('var(--fire)', 'DATES D\'UTILISATION — MAX 8H (1 SEUL SHIFT)')}
    <div class="field-row">
      <div class="form-field"><div class="field-label">Date</div>
        <input class="field-input" id="f_date" type="date"></div>
      <div class="form-field"><div class="field-label">Durée</div>
        <input class="field-input" id="f_duree" placeholder="Ex : 4h"></div>
    </div>
    <div class="field-row">
      <div class="form-field"><div class="field-label">Heure début</div>
        <input class="field-input" id="f_hdebut" type="time"></div>
      <div class="form-field"><div class="field-label">Heure fin</div>
        <input class="field-input" id="f_hfin" type="time"></div>
    </div>
  </div>

  ${sectionHtml('var(--fire)', 'DESCRIPTION DES TRAVAUX')}
    <div class="form-field"><div class="field-label">Lieu d'exécution</div>
      <input class="field-input" id="f_lieu" placeholder="Zone / Bâtiment"></div>
    <div class="form-field"><div class="field-label">Type de travaux</div>
      ${checkboxGrid(['Soudage au chalumeau','Soudage électrique','Découpage au chalumeau','Découpage électrique','Meulage - tronçonnage','Autres'])}</div>
    <div class="form-field"><div class="field-label">Description détaillée</div>
      <textarea class="field-input" id="f_desc" placeholder="Décrivez les travaux, le matériel..."></textarea></div>
  </div>

  ${sectionHtml('var(--fire)', 'RISQUES LIÉS À L\'ENVIRONNEMENT')}
    ${checkboxGrid(['Matériaux combustibles à proximité','Produits inflammables','Installations dangereuses','Coactivité','Autres risques'])}
  </div>

  ${sectionHtml('var(--fire)', 'MESURES DE PRÉVENTION')}
    ${checklistItems([
      'Plan de prévention établi (si nécessaire)',
      'Matériel en bon état de fonctionnement',
      'Matériaux combustibles/inflammables éloignés (> 1,5 m)',
      'Zone de travail aérée',
      'Système de détection neutralisé si nécessaire',
      'EPI adaptés portés (lunettes, gants, tablier)',
      'Surveillance des projections incandescentes',
      'Surveillance maintenue 2h après arrêt du travail',
      'Système de détection remis en service',
      'Extincteur disponible et accessible sur la zone'
    ])}
  </div>

  ${sectionHtml('var(--fire)', 'AUTORISATION & VALIDITÉ')}
    <div class="form-field"><div class="field-label">Travail autorisé</div>
      <div class="radio-group">
        <div class="radio-btn" onclick="selectRadio(this,'auth','OUI')" data-grp="auth" data-val="OUI">OUI</div>
        <div class="radio-btn" onclick="selectRadio(this,'auth','NON')" data-grp="auth" data-val="NON">NON</div>
      </div></div>
    <div class="field-row">
      <div class="form-field"><div class="field-label">Validité — Du</div>
        <input class="field-input" id="f_valid_du" type="date"></div>
      <div class="form-field"><div class="field-label">Au</div>
        <input class="field-input" id="f_valid_au" type="date"></div>
    </div>
    <div class="form-field" style="background:#FEF3C7;border-radius:6px;margin:8px 12px 12px">
      <div style="font-size:11px;color:#92400E;font-style:italic">
        ⚠️ La personne ayant autorisé ne doit pas être impliquée dans l'exécution.
      </div>
    </div>
  </div>

  ${sectionHtml('var(--fire)', 'SIGNATURES')}
    <div class="form-field"><div class="field-label">Watch man — Nom</div>
      <input class="field-input" id="f_sig_watch" placeholder="Nom"></div>
    <div class="form-field"><div class="field-label">Demandeur / Exécutant — Nom</div>
      <input class="field-input" id="f_sig_exec" placeholder="Nom"></div>
    <div class="form-field"><div class="field-label">Autorisé par — Nom</div>
      <input class="field-input" id="f_sig_auth" placeholder="Nom du responsable"></div>
  </div>`;
}


/* ---- FORMULAIRE HAUTEUR ---- */
function buildHeightForm() {
  return `
  ${sectionHtml('var(--height)', 'IDENTIFICATION')}
    <div class="form-field"><div class="field-label">Lieu</div>
      <input class="field-input" id="h_lieu" placeholder="Zone / Bâtiment"></div>
    <div class="field-row">
      <div class="form-field"><div class="field-label">Date</div>
        <input class="field-input" id="h_date" type="date"></div>
      <div class="form-field"><div class="field-label">N° Permis</div>
        <input class="field-input" value="${currentPermitNum}" readonly style="color:var(--muted)"></div>
    </div>
    <div class="form-field"><div class="field-label">Entreprise observée</div>
      <input class="field-input" id="h_entreprise" placeholder="Nom de l'entreprise"></div>
    <div class="form-field"><div class="field-label">Responsable des travaux</div>
      <input class="field-input" id="h_responsable" placeholder="Nom et prénom"></div>
    <div class="field-row">
      <div class="form-field"><div class="field-label">Heure début</div>
        <input class="field-input" id="h_hdebut" type="time"></div>
      <div class="form-field"><div class="field-label">Heure fin</div>
        <input class="field-input" id="h_hfin" type="time"></div>
    </div>
    <div class="form-field"><div class="field-label">Département / Entreprise extérieure</div>
      <input class="field-input" id="h_dept" placeholder="Maintenance / Entreprise XY"></div>
    <div class="form-field"><div class="field-label">Description des travaux</div>
      <textarea class="field-input" id="h_desc" placeholder="Nature des travaux en hauteur..."></textarea></div>
  </div>

  ${sectionHtml('var(--height)', 'EPI À UTILISER')}
    ${checklistItems([
      'Harnais antichute certifié (points d\'ancrage au-dessus de la tête si possible)',
      'Chaussures de sécurité',
      'Casque de sécurité',
      'Gants de protection',
      'Lunettes de sécurité',
      'Gilet ou vêtement haute visibilité',
      'Imperméable de pluie'
    ])}
  </div>

  ${sectionHtml('var(--height)', 'ÉQUIPEMENTS OBLIGATOIRES')}
    ${checklistItems([
      'Échafaudage vérifié et approuvé',
      'Nacelle à élévation verticale',
      'Nacelle à élévation multidirectionnelle',
      'Échelle autorisée (travail exceptionnel et de courte durée)',
      'Ligne de vie vérifiée et approuvée',
      'Dispositif antichute',
      'Grues (avec permis)',
      'Vérification autorisation de conduite'
    ])}
    <div class="form-field" style="background:#EFF6FF">
      <div style="font-size:11px;color:#1E40AF;font-style:italic">
        N.B : 1 ou 2 travailleurs max dans la nacelle + 1 au sol pour opérer depuis la station locale.
      </div>
    </div>
  </div>

  ${sectionHtml('var(--height)', 'PRÉALABLES AUX TRAVAUX EN HAUTEUR')}
    ${checklistItems([
      'Prévoir un surveillant',
      'Zone d\'exclusion des travaux en hauteur délimitée',
      'Examen visuel du dispositif antichute (harnais / longe / absorbeur / antichute) : étiqueté et conforme',
      'Examen visuel du point d\'accroche'
    ])}
  </div>

  ${sectionHtml('var(--height)', 'POINTS À VÉRIFIER (OUI / NON / N/A)')}
    ${radioQuestions([
      'Le « Pré-job briefing » et le « Feu vert sécurité » ont-ils été réalisés ?',
      'Le casque avec jugulaire est-il porté par tout le personnel présent en hauteur ?',
      'Lorsque le port du harnais est requis, est-il porté et ajusté ? (hors barrières fixes ou dans une PEMP)',
      'La zone de chute potentielle est-elle libre d\'obstacle lors de travaux avec harnais ?',
      'Tout personnel avec harnais est-il attaché à des points d\'ancrage pré-définis ?',
      'L\'équipe sait-elle que toute personne en hauteur avec harnais doit rester visible ou audible ?',
      'Une distance de sécurité avec les dangers potentiels est-elle prise en compte (lignes électriques, coactivité) ?',
      'Les espaces, trous ou zones fragiles des planchers, garde-corps et toits sont-ils identifiés/protégés ?',
      'Les outils sont-ils sécurisés pour éviter les chutes d\'objets et/ou la zone en contrebas est-elle balisée ?',
      'L\'échafaudage a-t-il été inspecté et déclaré sûr pour utilisation ?',
      'L\'équipe sait-elle que le déplacement d\'une PEMP déployée ou d\'un échafaudage occupé est interdit ?',
      'Toutes les personnes impliquées sont-elles positionnées hors de la ligne de danger ?'
    ], 'hq')}
  </div>

  ${sectionHtml('var(--height)', 'AUTORISATION & SIGNATURES')}
    <div class="form-field"><div class="field-label">Travail en hauteur autorisé</div>
      <div class="radio-group">
        <div class="radio-btn" onclick="selectRadio(this,'hauth','OUI')" data-grp="hauth" data-val="OUI">OUI</div>
        <div class="radio-btn" onclick="selectRadio(this,'hauth','NON')" data-grp="hauth" data-val="NON">NON</div>
      </div></div>
    <div class="form-field"><div class="field-label">Respect des conditions</div>
      <div class="radio-group">
        <div class="radio-btn" onclick="selectRadio(this,'hrespect','OUI')" data-grp="hrespect" data-val="OUI">OUI</div>
        <div class="radio-btn" onclick="selectRadio(this,'hrespect','NON')" data-grp="hrespect" data-val="NON">NON</div>
      </div></div>
    <div class="form-field"><div class="field-label">Responsable HSE — Nom</div>
      <input class="field-input" id="h_hse" placeholder="Nom"></div>
    <div class="form-field"><div class="field-label">Commentaires</div>
      <textarea class="field-input" id="h_commentaires" placeholder="Observations..."></textarea></div>
  </div>`;
}


/* ---- FORMULAIRE ESPACE CONFINE ---- */
function buildConfinedForm() {
  return `
  ${sectionHtml('var(--confined)', 'IDENTIFICATION')}
    <div class="form-field"><div class="field-label">Lieu / Zone d'intervention</div>
      <input class="field-input" id="c_lieu" placeholder="Ex : Cuve C4, Silo B2"></div>
    <div class="field-row">
      <div class="form-field"><div class="field-label">Date</div>
        <input class="field-input" id="c_date" type="date"></div>
      <div class="form-field"><div class="field-label">N° Permis</div>
        <input class="field-input" value="${currentPermitNum}" readonly style="color:var(--muted)"></div>
    </div>
    <div class="field-row">
      <div class="form-field"><div class="field-label">Heure début</div>
        <input class="field-input" id="c_hdebut" type="time"></div>
      <div class="form-field"><div class="field-label">Heure fin</div>
        <input class="field-input" id="c_hfin" type="time"></div>
    </div>
    <div class="form-field"><div class="field-label">Responsable des travaux</div>
      <input class="field-input" id="c_responsable" placeholder="Nom et prénom"></div>
    <div class="form-field"><div class="field-label">Entreprise / Département</div>
      <input class="field-input" id="c_entreprise" placeholder="Nom de l'entreprise"></div>
    <div class="form-field"><div class="field-label">Description des travaux</div>
      <textarea class="field-input" id="c_desc" placeholder="Nature de l'intervention..."></textarea></div>
  </div>

  ${sectionHtml('var(--confined)', 'CARACTÉRISTIQUES DE L\'ESPACE')}
    <div class="form-field"><div class="field-label">Type d'espace confiné</div>
      ${checkboxGrid(['Cuve / Réservoir','Silo','Tranchée / Fouille','Galerie souterraine','Puits / Fosse','Autre'])}</div>
    <div class="form-field"><div class="field-label">Atmosphère potentiellement</div>
      ${checkboxGrid(['Toxique','Explosible','Anoxique (manque O²)','Asphyxiante'])}</div>
  </div>

  ${sectionHtml('var(--confined)', 'EPI REQUIS')}
    ${checklistItems([
      'Harnais antichute avec longe',
      'Appareil respiratoire isolant (ARI)',
      'Masque à filtre adapté',
      'Casque de sécurité',
      'Gants de protection chimique',
      'Combinaison de protection',
      'Chaussures de sécurité',
      'Détecteur de gaz individuel'
    ])}
  </div>

  ${sectionHtml('var(--confined)', 'POINTS À VÉRIFIER (OUI / NON / N/A)')}
    ${radioQuestions([
      'L\'espace a-t-il été vidé, nettoyé et dégazé avant l\'entrée ?',
      'Une analyse atmosphérique a-t-elle été réalisée (O², gaz toxiques, explosibles) ?',
      'Les teneurs en O² sont-elles comprises entre 19,5 % et 23,5 % ?',
      'Un surveillant extérieur est-il présent en permanence ?',
      'Les équipements de sauvetage sont-ils disponibles et vérifiés ?',
      'La communication entre l\'intérieur et l\'extérieur est-elle assurée ?',
      'Les entrées / sorties sont-elles balisées et sécurisées ?',
      'Un système de ventilation forcée est-il en place si nécessaire ?',
      'Le nombre maximal de personnes autorisées à l\'intérieur est-il défini ?',
      'Un plan d\'urgence et d\'évacuation est-il établi ?',
      'Les sources d\'énergie (électrique, pneumatique) sont-elles consignées ?',
      'Les entrées de fluides sont-elles obturées / aveuglées ?'
    ], 'cq')}
  </div>

  ${sectionHtml('var(--confined)', 'MESURES D\'URGENCE')}
    <div class="form-field"><div class="field-label">Numéro d'urgence sur site</div>
      <input class="field-input" id="c_urgence" placeholder="15, 18, numéro interne..."></div>
    <div class="form-field"><div class="field-label">Point de rassemblement</div>
      <input class="field-input" id="c_rassemblement" placeholder="Lieu en cas d'urgence"></div>
  </div>

  ${sectionHtml('var(--confined)', 'AUTORISATION & SIGNATURES')}
    <div class="form-field"><div class="field-label">Responsable HSE / Donneur d'ordre</div>
      <input class="field-input" id="c_hse" placeholder="Nom et prénom"></div>
    <div class="form-field"><div class="field-label">Travail en espace confiné autorisé</div>
      <div class="radio-group">
        <div class="radio-btn" onclick="selectRadio(this,'cauth','OUI')" data-grp="cauth" data-val="OUI">OUI</div>
        <div class="radio-btn" onclick="selectRadio(this,'cauth','NON')" data-grp="cauth" data-val="NON">NON</div>
      </div></div>
    <div class="form-field"><div class="field-label">Exécutant — Nom</div>
      <input class="field-input" id="c_exec" placeholder="Nom de l'exécutant"></div>
    <div class="form-field"><div class="field-label">Commentaires</div>
      <textarea class="field-input" id="c_commentaires" placeholder="Observations..."></textarea></div>
  </div>`;
}
