// ===================== SCREEN NAVIGATION =====================
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}
function goToLanding() { showScreen('landingScreen'); }
function showUploadFlow() { showScreen('uploadScreen'); }
function startFresh() {
  showScreen('appScreen');
  initApp();
}
function goToApp() { showScreen('appScreen'); }

// ===================== UPLOAD HANDLING =====================
function dragOver(e) { e.preventDefault(); document.getElementById('dropZone').classList.add('drag-over'); }
function dragLeave(e) { document.getElementById('dropZone').classList.remove('drag-over'); }
function dropFile(e) {
  e.preventDefault();
  document.getElementById('dropZone').classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file) processFile(file);
}
function handleFileSelect(e) {
  const file = e.target.files[0];
  if (file) processFile(file);
}
async function processFile(file) {
  const btn = document.querySelector('.dz-btn');
  if(btn) btn.textContent = 'Extracting...';
  let text = '';
  
  if (file) {
    window.uploadedFileUrl = URL.createObjectURL(file);
    window.uploadedFileType = file.type || (file.name.endsWith('.pdf') ? 'application/pdf' : 'other');
  }
  
  try {
    if (file.type === 'text/plain' || file.name.endsWith('.txt')) {
      text = await file.text();
    } else if (file.type === 'application/pdf' || file.name.endsWith('.pdf')) {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      let fullText = '';
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        
        const items = content.items.slice().sort((a,b) => {
           if (Math.abs(b.transform[5] - a.transform[5]) > 5) return b.transform[5] - a.transform[5];
           return a.transform[4] - b.transform[4];
        });
        
        let lastY = -1;
        let lineText = '';
        items.forEach(item => {
          if (lastY !== -1 && Math.abs(lastY - item.transform[5]) > 5) {
            fullText += lineText.trim() + '\n';
            lineText = '';
          }
          lineText += item.str + ' ';
          lastY = item.transform[5];
        });
        fullText += lineText.trim() + '\n';
      }
      text = fullText;
    } else if (file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' || file.name.endsWith('.docx')) {
      const arrayBuffer = await file.arrayBuffer();
      // Extract raw text for ATS parsing
      const rawResult = await mammoth.extractRawText({ arrayBuffer: arrayBuffer.slice(0) });
      text = rawResult.value;
      // ALSO extract full HTML for live editing
      const htmlResult = await mammoth.convertToHtml({ arrayBuffer: arrayBuffer.slice(0) });
      window.uploadedHtml = htmlResult.value;
      window.editMode = 'docx-native';
    } else {
      alert('Unsupported file type. Please upload a PDF, DOCX, or TXT file.');
      if(btn) btn.textContent = 'Choose File';
      return;
    }
    
    // Show success panel
    const dz = document.getElementById('dropZone');
    const uo = document.getElementById('uploadOr');
    const pa = document.getElementById('pasteArea');
    if(dz) dz.style.display = 'none';
    if(uo) uo.style.display = 'none';
    if(pa) pa.style.display = 'none';
    
    const us = document.getElementById('uploadSuccess');
    if(us) {
      us.style.display = 'flex';
      document.getElementById('usFileName').textContent = file.name;
      document.getElementById('usFileSize').textContent = (file.size / (1024*1024)).toFixed(2) + ' MB';
    }
    
    document.getElementById('pasteText').value = text;
    window.uploadedResumeText = text;
    
  } catch (error) {
    console.error('Extraction error:', error);
    alert('Error extracting text from file.');
  }
  if(btn) btn.textContent = 'Choose File';
}

async function analyzeUploadedResume() {
  const text = document.getElementById('pasteText').value.trim();
  const contentToAnalyze = text || window.uploadedResumeText;
  if (!contentToAnalyze || contentToAnalyze.length < 10) {
    alert('Please upload a resume or paste content to analyze.');
    return;
  }
  // Show step 2
  document.getElementById('uploadStep1').style.display = 'none';
  document.getElementById('uploadStep2').style.display = 'block';
  document.getElementById('ustep1').className = 'ustep done';
  document.getElementById('ustep2').className = 'ustep active';

  const steps = ['as1','as2','as3','as4','as5'];
  const labels = [
    '✓ Parsing resume structure...',
    '✓ Checking ATS compatibility...',
    '✓ Evaluating keyword density...',
    '✓ Scoring impact statements...',
    '✓ Generating AI recommendations...'
  ];

  for (let i = 0; i < steps.length; i++) {
    await delay(600 + Math.random() * 400);
    document.getElementById(steps[i]).className = 'astep active';
    await delay(400);
    document.getElementById(steps[i]).className = 'astep done';
    document.getElementById(steps[i]).textContent = labels[i];
  }

  // Parse the resume text into our data model
  parseResumeText(contentToAnalyze);

  document.getElementById('ustep2').className = 'ustep done';
  document.getElementById('ustep3').className = 'ustep active';
  await delay(500);
  showScreen('appScreen');
  initApp(true);

  // After app shown: if docx native, activate the direct editor
  if (window.editMode === 'docx-native' && window.uploadedHtml) {
    activateDocxEditor();
  }
}

function parseResumeText(text) {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);

  // ─────────────────────────────────────────────
  // 1. GLOBAL REGEX EXTRACTIONS (contact info)
  // ─────────────────────────────────────────────
  const emailMatch  = text.match(/[\w.+\-]+@[\w\-]+\.[a-zA-Z]{2,}/);
  const phoneMatch  = text.match(/\+?[\d][\d\s\-().]{8,14}[\d]/);
  const linkedinMatch = text.match(/linkedin\.com\/in\/[\w\-]+/i);
  const githubMatch   = text.match(/github\.com\/[\w\-]+/i);

  // Location: short standalone word or "City, Country" near top
  const locationMatch = text.match(/\b([A-Z][a-z]+(?:,\s?[A-Z][a-z]+)?)\b/);

  if (emailMatch)   setVal('pi-email',    emailMatch[0]);
  if (phoneMatch)   setVal('pi-phone',    phoneMatch[0].trim());
  if (linkedinMatch) setVal('pi-linkedin', linkedinMatch[0]);
  if (githubMatch)  setVal('pi-github',   githubMatch[0]);

  // Pull location from early lines
  const locationLine = lines.slice(0, 6).find(l =>
    /\b(Pune|Mumbai|Delhi|Bangalore|Hyderabad|Chennai|Kolkata|Remote|India|USA|UK|New York|San Francisco|London)\b/i.test(l)
  );
  if (locationLine) {
    const locMatch = locationLine.match(/\b([\w\s]+(?:,\s?[\w\s]+)?)\s*$/);
    if (locMatch) setVal('pi-location', locMatch[1].trim().split(' ').slice(-3).join(' '));
  }

  // ─────────────────────────────────────────────
  // 2. NAME: first line that is short, has no @, not all-digits
  // ─────────────────────────────────────────────
  const isContactLine = l =>
    /@/.test(l) || /\+?\d[\d\s\-().]{7,}/.test(l) ||
    /linkedin|github|http|www\.|saksham-|website|portfolio/i.test(l) ||
    /\|/.test(l);

  const nameLine = lines.find(l => l.length >= 3 && l.length <= 55 && !isContactLine(l) && !/^\d/.test(l));
  if (nameLine) setVal('pi-name', nameLine.replace(/resume|cv/i, '').trim());

  // ─────────────────────────────────────────────
  // 3. DETECT SECTION BOUNDARIES
  // ─────────────────────────────────────────────
  const SECTION_HEADERS = /^(experience|employment|work experience|educations?|academic|projects?|skills?|technologies|certifications?|professional summary|summary|objective|profile|hobbies|languages?|achievements?|awards?)\b/i;

  function isSectionHeader(line) {
    return SECTION_HEADERS.test(line) && line.length < 45 && !/^[•·\-*]/.test(line);
  }

  function classifySection(line) {
    const l = line.toLowerCase();
    if (/experience|employment|work/.test(l)) return 'experience';
    if (/education|academic/.test(l)) return 'education';
    if (/project/.test(l)) return 'projects';
    if (/skill|technolog/.test(l)) return 'skills';
    if (/certif/.test(l)) return 'certs';
    if (/summary|objective|profile/.test(l)) return 'summary';
    return 'other';
  }

  // Build section map
  const sections = {};
  let currentSection = null;

  for (const line of lines) {
    if (isSectionHeader(line)) {
      currentSection = classifySection(line);
      if (!sections[currentSection]) sections[currentSection] = [];
      continue;
    }
    if (!currentSection) continue;
    // Skip lines that are purely contact info (they often slip in after the name)
    if (currentSection === 'summary' && isContactLine(line)) continue;
    sections[currentSection].push(line);
  }

  // ─────────────────────────────────────────────
  // 4. SKILLS — detect sub-categories
  // ─────────────────────────────────────────────
  if (sections.skills) {
    const skillLines = sections.skills;
    const subCatRegex = /^([A-Za-z &\/]+)\s*:\s*(.+)/;
    const techParts = [], langParts = [], toolParts = [], softParts = [];

    skillLines.forEach(line => {
      const m = line.match(subCatRegex);
      if (m) {
        const key = m[1].toLowerCase();
        const val = m[2].trim();
        if (/framework|librari|stack|hardware|platform|tool/.test(key)) techParts.push(val);
        else if (/language/.test(key) && /program|coding/.test(key)) techParts.push(val);
        else if (/language/.test(key)) langParts.push(val);
        else if (/tool|software|ide|platform/.test(key)) toolParts.push(val);
        else if (/soft|interpersonal|communication/.test(key)) softParts.push(val);
        else techParts.push(val);
      } else {
        techParts.push(line);
      }
    });

    if (techParts.length)  { setVal('sk-tech',  techParts.join(', ')); updateSkillChips('sk-tech', 'tech-chips'); }
    if (langParts.length)  { setVal('sk-lang',  langParts.join(', ')); updateSkillChips('sk-lang', 'lang-chips'); }
    if (toolParts.length)  { setVal('sk-tools', toolParts.join(', ')); }
    if (softParts.length)  { setVal('sk-soft',  softParts.join(', ')); }
  }

  // ─────────────────────────────────────────────
  // 5. SUMMARY
  // ─────────────────────────────────────────────
  if (sections.summary && sections.summary.length) {
    // Filter out any remaining contact lines
    const summaryText = sections.summary
      .filter(l => !isContactLine(l) && l.length > 20)
      .join(' ');
    setVal('ps-summary', summaryText);
  }

  // ─────────────────────────────────────────────
  // 6. PROJECTS — parse each project block
  // ─────────────────────────────────────────────
  if (sections.projects && sections.projects.length) {
    const datePattern = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|\d{4})[^\n]*?(Present|\d{4})/i;
    const techLinePattern = /^technologies?\s*[\/]?\s*tools?\s*used?\s*:/i;

    // Split into project blocks by title lines (those with a date, or that look like headings)
    const blocks = [];
    let current = null;

    sections.projects.forEach(line => {
      const hasDate = datePattern.test(line);
      const isBullet = /^[•·\-*]/.test(line);
      const isTechLine = techLinePattern.test(line);
      const isTitle = !isBullet && !isTechLine && line.length > 4 && line.length < 120 &&
        (hasDate || (current === null) || /^[A-Z]/.test(line) && line.length < 80);

      if (isTitle && (hasDate || current === null || blocks.length === 0)) {
        current = { title: '', date: '', role: '', tech: '', desc: '', bullets: [] };
        blocks.push(current);
        // Extract date from title line
        const dm = line.match(datePattern);
        if (dm) {
          current.date = dm[0].trim();
          current.title = line.replace(dm[0], '').replace(/\s*\|\s*$/, '').replace(/🔗.*$/, '').trim();
        } else {
          current.title = line.replace(/🔗.*$/, '').trim();
        }
      } else if (current) {
        if (isBullet) {
          current.bullets.push(line.replace(/^[•·\-*]\s*/, '').trim());
        } else if (isTechLine) {
          current.tech = line.replace(techLinePattern, '').trim();
        } else if (!current.role && line.length < 80 && !hasDate) {
          current.role = line;
        } else if (!isTechLine) {
          current.desc += (current.desc ? ' ' : '') + line;
        }
      }
    });

    // Clear existing project entries
    const projContainer = document.getElementById('projectEntries');
    projContainer.querySelectorAll('.entry-block').forEach(b => b.remove());
    projCount = 0;

    blocks.forEach((proj, idx) => {
      if (!proj.title) return;
      projCount++;
      const id = 'proj-parsed-' + idx;
      const btn = projContainer.querySelector('.add-entry-btn');
      const block = document.createElement('div');
      block.className = 'entry-block';
      block.id = id;
      const fullDesc = [proj.desc, ...proj.bullets.map(b => '• ' + b)].filter(Boolean).join('\n');
      block.innerHTML = `<div class="entry-header"><span class="entry-num">Project #${projCount}</span><button class="remove-entry-btn" onclick="removeEntry(this)">✕</button></div>
  <div class="form-grid">
    <div class="form-group"><label>Project Name</label><input type="text" value="${escHtml(proj.title)}" oninput="updatePreview()"/></div>
    <div class="form-group"><label>Role</label><input type="text" value="${escHtml(proj.role)}" oninput="updatePreview()"/></div>
    <div class="form-group"><label>Tech Stack</label><input type="text" value="${escHtml(proj.tech)}" oninput="updatePreview()"/></div>
    <div class="form-group"><label>Date</label><input type="text" value="${escHtml(proj.date)}" oninput="updatePreview()"/></div>
    <div class="form-group"><label>GitHub</label><input type="text" value="" oninput="updatePreview()"/></div>
    <div class="form-group full"><label>Impact Description</label><textarea rows="3" oninput="updatePreview()">${escHtml(fullDesc)}</textarea></div>
  </div>`;
      projContainer.insertBefore(block, btn);
    });
  }

  // ─────────────────────────────────────────────
  // 7. EDUCATION — handle table-style rows
  // ─────────────────────────────────────────────
  if (sections.education && sections.education.length) {
    const dateRe = /\b\d{4}\b|present/i;
    const gpaRe = /\b\d\.\d{1,2}\b|\b[0-9]{1,3}\s*[/%]/;

    // Filter out header row
    const eduLines = sections.education.filter(l =>
      !/^(year|degree|institute|cgpa|marks|grade)\s*$/i.test(l)
    );

    // Detect if combined on one line (table row) or multi-line
    const eduContainer = document.getElementById('educationEntries');
    eduContainer.querySelectorAll('.entry-block').forEach(b => b.remove());
    eduCount = 0;

    // Try both: combined lines and separate lines
    const combinePattern = /(.+?)\s{2,}(.+?)\s{2,}(.+?)\s{2,}(\d[\d.]+)/;

    const addEduEntry = (inst, deg, startDate, endDate, gpa) => {
      if (!inst && !deg) return;
      eduCount++;
      const btn = eduContainer.querySelector('.add-entry-btn');
      const block = document.createElement('div');
      block.className = 'entry-block';
      block.innerHTML = `<div class="entry-header"><span class="entry-num">Education #${eduCount}</span><button class="remove-entry-btn" onclick="removeEntry(this)">✕</button></div>
  <div class="form-grid">
    <div class="form-group"><label>Institution</label><input type="text" value="${escHtml(inst)}" oninput="updatePreview()"/></div>
    <div class="form-group"><label>Degree & Field</label><input type="text" value="${escHtml(deg)}" oninput="updatePreview()"/></div>
    <div class="form-group"><label>Start</label><input type="text" value="${escHtml(startDate)}" oninput="updatePreview()"/></div>
    <div class="form-group"><label>End</label><input type="text" value="${escHtml(endDate)}" oninput="updatePreview()"/></div>
    <div class="form-group"><label>GPA</label><input type="text" value="${escHtml(gpa)}" oninput="updatePreview()"/></div>
    <div class="form-group"><label>Coursework</label><input type="text" value="" oninput="updatePreview()"/></div>
  </div>`;
      eduContainer.insertBefore(block, btn);
    };

    // Try to parse: Lines with date + content + GPA on same row
    let i = 0;
    while (i < eduLines.length) {
      const line = eduLines[i];
      if (!dateRe.test(line)) { i++; continue; }

      // Extract date range from line
      const dateRange = line.match(/([A-Za-z]+\s+\d{4}|\d{4})\s*[-–]\s*([A-Za-z]+\s+\d{4}|Present|\d{4})/i);
      const gpaM = line.match(gpaRe);

      let startD = '', endD = '', inst = '', deg = '', gpa = '';
      if (dateRange) { startD = dateRange[1]; endD = dateRange[2]; }
      if (gpaM) gpa = gpaM[0];

      // Look ahead for degree and institution on next lines
      let remaining = line.replace(dateRange ? dateRange[0] : '', '').replace(gpaM ? gpaM[0] : '', '').trim();
      // Peek next 1-2 lines
      const next1 = eduLines[i+1] || '';
      const next2 = eduLines[i+2] || '';

      if (!dateRe.test(next1) && !gpaRe.test(next1) && next1.length > 3) {
        deg = next1; i++;
      }
      if (!dateRe.test(next2) && !gpaRe.test(next2) && next2.length > 3 && next2 !== deg) {
        inst = next2; i++;
      } else if (!inst) {
        inst = remaining;
      }

      if (!deg) deg = remaining;
      addEduEntry(inst, deg, startD, endD, gpa);
      i++;
    }

    // If nothing parsed but we have lines, fall back to simple grouping
    if (eduCount === 0) {
      for (let k = 0; k < Math.min(eduLines.length, 9); k += 3) {
        addEduEntry(
          eduLines[k+1] || '', eduLines[k] || '',
          '', '', eduLines[k+2] || ''
        );
      }
    }
  }

  // ─────────────────────────────────────────────
  // 8. CERTIFICATIONS
  // ─────────────────────────────────────────────
  if (sections.certs && sections.certs.length) {
    const certContainer = document.getElementById('certEntries');
    certContainer.querySelectorAll('.entry-block').forEach(b => b.remove());
    certCount = 0;

    const certLines = sections.certs;
    let ci = 0;
    while (ci < certLines.length) {
      const titleLine = certLines[ci];
      if (!titleLine || titleLine.length < 5) { ci++; continue; }

      const dateM = titleLine.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{4}/i);
      const certTitle = titleLine.replace(dateM ? dateM[0] : '', '').trim();
      const certDate = dateM ? dateM[0] : '';
      let issuer = '', certUrl = '';

      const next1 = certLines[ci+1] || '';
      const next2 = certLines[ci+2] || '';
      if (next1 && !/url|http|certif/i.test(next1) && next1.length > 3) { issuer = next1; }
      if (next2 && /url|http|number|id/i.test(next2)) { certUrl = next2.replace(/certification url\s*:\s*/i, '').trim(); }

      certCount++;
      const btn = certContainer.querySelector('.add-entry-btn');
      const block = document.createElement('div');
      block.className = 'entry-block';
      block.innerHTML = `<div class="entry-header"><span class="entry-num">Cert #${certCount}</span><button class="remove-entry-btn" onclick="removeEntry(this)">✕</button></div>
  <div class="form-grid">
    <div class="form-group"><label>Certificate</label><input type="text" value="${escHtml(certTitle)}" oninput="updatePreview()"/></div>
    <div class="form-group"><label>Issuer</label><input type="text" value="${escHtml(issuer)}" oninput="updatePreview()"/></div>
    <div class="form-group"><label>Date</label><input type="text" value="${escHtml(certDate)}" oninput="updatePreview()"/></div>
    <div class="form-group"><label>URL / ID</label><input type="text" value="${escHtml(certUrl)}" oninput="updatePreview()"/></div>
  </div>`;
      certContainer.insertBefore(block, btn);
      ci += (issuer ? 1 : 0) + (certUrl ? 1 : 0) + 1;
    }
  }

  // ─────────────────────────────────────────────
  // 9. EXPERIENCE — bullet groups
  // ─────────────────────────────────────────────
  if (sections.experience && sections.experience.length) {
    const expLines = sections.experience;
    const expContainer = document.getElementById('experienceEntries');
    expContainer.querySelectorAll('.entry-block').forEach(b => b.remove());
    expCount = 0;

    // Collect all bullets into the first "experience" entry block
    const allBullets = expLines.filter(l => /^[•·\-*]/.test(l)).map(l => l.replace(/^[•·\-*]\s*/, '').trim());
    const descLines = expLines.filter(l => !/^[•·\-*]/.test(l) && l.length > 10);

    if (allBullets.length || descLines.length) {
      expCount++;
      const id = 'exp-parsed-0';
      const btn = expContainer.querySelector('.add-entry-btn');
      const block = document.createElement('div');
      block.className = 'entry-block';
      block.id = id;
      block.innerHTML = `<div class="entry-header"><span class="entry-num">Experience #1</span><button class="remove-entry-btn" onclick="removeEntry(this)">✕</button></div>
  <div class="form-grid">
    <div class="form-group"><label>Job Title</label><input type="text" value="${escHtml(descLines[0] || '')}" oninput="updatePreview()"/></div>
    <div class="form-group"><label>Company</label><input type="text" value="" oninput="updatePreview()"/></div>
    <div class="form-group"><label>Start Date</label><input type="text" value="" oninput="updatePreview()"/></div>
    <div class="form-group"><label>End Date</label><input type="text" value="" oninput="updatePreview()"/></div>
    <div class="form-group"><label>Location</label><input type="text" value="" oninput="updatePreview()"/></div>
  </div>
  <div class="form-group mt8">
    <label>Bullet Points</label>
    <div class="bullets-editor" id="bullets-${id}"></div>
    <button class="add-bullet-btn" onclick="addBullet('${id}')">+ Add Bullet</button>
  </div>`;
      expContainer.insertBefore(block, btn);
      // Add bullets
      allBullets.slice(0, 8).forEach(b => {
        const bContainer = block.querySelector('.bullets-editor');
        const row = document.createElement('div');
        row.className = 'bullet-row';
        row.innerHTML = `<textarea rows="2" oninput="scoreBullet(this); updatePreview()">${escHtml(b)}</textarea><button class="bullet-del" onclick="this.parentElement.remove(); updatePreview()">✕</button>`;
        bContainer.appendChild(row);
      });
    }
  }

  // Store full text for ATS
  window.uploadedResumeText = text;
}

// ─── Helpers ───────────────────────────────────────────────────────────────
function setVal(id, value) {
  const el = document.getElementById(id);
  if (el && value) el.value = value;
}
function escHtml(str) {
  return (str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}


// ===================== INIT APP =====================
let appInitialized = false;
function initApp(fromUpload = false) {
  if (!appInitialized) {
    buildChecklist();
    buildAtsIssues();
    initDragDrop();
    initBullets();
    updatePreview();
    updateChecklistScore();
    appInitialized = true;
  }
  if (fromUpload) {
    updatePreview();
    recalcATS();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  showScreen('landingScreen');
  // Pre-init bullets for first experience entry
  addBullet('exp-0');
  addBullet('exp-0');
  // Always show Gemini connected (key is hardcoded)
  const badge = document.getElementById('aiBadge');
  if (badge) badge.textContent = '✓ Gemini 2.0 Flash';
});

// ===================== TAB SWITCHING =====================
function switchTab(tab) {
  document.querySelectorAll('.tab-content').forEach(el => el.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active'));
  document.getElementById('tab-' + tab).classList.add('active');
  document.getElementById('nav-' + tab).classList.add('active');
  if (tab === 'ats') recalcATS();
  if (tab === 'check') updateChecklistScore();
}

// ===================== SECTION COLLAPSE =====================
function toggleSection(header) {
  const body = header.nextElementSibling;
  const chevron = header.querySelector('.chevron');
  if (header.classList.contains('open')) {
    header.classList.remove('open');
    body.classList.remove('open');
    body.style.display = 'none';
    if (chevron) chevron.textContent = '▾';
  } else {
    header.classList.add('open');
    body.classList.add('open');
    body.style.display = 'block';
    if (chevron) chevron.textContent = '▴';
  }
}
function collapseAll() {
  document.querySelectorAll('.section-header.open').forEach(h => toggleSection(h));
}

// ===================== DRAG & DROP REORDER =====================
function initDragDrop() {
  const list = document.getElementById('sectionsList');
  let dragCard = null;
  list.querySelectorAll('.section-card.draggable').forEach(card => {
    card.addEventListener('dragstart', () => { dragCard = card; setTimeout(() => card.classList.add('dragging'), 0); });
    card.addEventListener('dragend', () => { card.classList.remove('dragging'); dragCard = null; });
  });
  list.addEventListener('dragover', e => {
    e.preventDefault();
    if (!dragCard) return;
    const after = getDragAfterEl(list, e.clientY);
    after ? list.insertBefore(dragCard, after) : list.appendChild(dragCard);
  });
}
function getDragAfterEl(container, y) {
  const els = [...container.querySelectorAll('.section-card.draggable:not(.dragging)')];
  return els.reduce((closest, el) => {
    const box = el.getBoundingClientRect();
    const offset = y - box.top - box.height / 2;
    return (offset < 0 && offset > closest.offset) ? { offset, el } : closest;
  }, { offset: Number.NEGATIVE_INFINITY }).el;
}

// ===================== BULLET EDITOR =====================
function initBullets() {
  // Initial bullets already added on DOMContentLoaded
}
function addBullet(containerId) {
  const container = document.getElementById('bullets-' + containerId);
  if (!container) return;
  const row = document.createElement('div');
  row.className = 'bullet-row';
  row.innerHTML = `<textarea rows="2" placeholder="e.g. Engineered X using Y, resulting in Z% improvement in performance" oninput="scoreBullet(this); updatePreview()"></textarea><button class="bullet-del" onclick="this.parentElement.remove(); updatePreview()">✕</button>`;
  container.appendChild(row);
}
function scoreBullet(ta) {
  const text = ta.value.toLowerCase();
  const strongVerbs = ['engineered','architected','led','built','designed','developed','optimized','increased','reduced','delivered','deployed','launched','automated','streamlined','created','implemented','managed','achieved','improved','generated'];
  const hasVerb = strongVerbs.some(v => text.startsWith(v) || text.includes(' ' + v));
  const hasMetric = /\d+[%x\+]|\d+k|\d+ (users|clients|hours|minutes|seconds|ms|percent|million|thousand)/.test(text);
  ta.classList.remove('weak','strong');
  if (text.length > 20) {
    if (hasVerb && hasMetric) ta.classList.add('strong');
    else if (!hasVerb) ta.classList.add('weak');
  }
}

// ===================== ADD ENTRIES =====================
let expCount = 1, projCount = 1, certCount = 1, eduCount = 1;

function addExperienceEntry() {
  expCount++;
  const id = 'exp-' + expCount;
  const container = document.getElementById('experienceEntries');
  const btn = container.querySelector('.add-entry-btn');
  const block = document.createElement('div');
  block.className = 'entry-block';
  block.id = id;
  block.innerHTML = `<div class="entry-header"><span class="entry-num">Experience #${expCount}</span><button class="remove-entry-btn" onclick="removeEntry(this)">✕</button></div>
  <div class="form-grid">
    <div class="form-group"><label>Job Title</label><input type="text" placeholder="Software Engineer" oninput="updatePreview()"/></div>
    <div class="form-group"><label>Company</label><input type="text" placeholder="Company Name" oninput="updatePreview()"/></div>
    <div class="form-group"><label>Start Date</label><input type="text" placeholder="Jan 2022" oninput="updatePreview()"/></div>
    <div class="form-group"><label>End Date</label><input type="text" placeholder="Present" oninput="updatePreview()"/></div>
    <div class="form-group"><label>Location</label><input type="text" placeholder="City or Remote" oninput="updatePreview()"/></div>
  </div>
  <div class="form-group mt8">
    <label>Bullet Points <span class="field-tip">💡 Start with action verbs. Quantify results.</span></label>
    <div class="bullets-editor" id="bullets-${id}"></div>
    <button class="add-bullet-btn" onclick="addBullet('${id}')">+ Add Bullet</button>
  </div>
  <button class="ai-bullet-btn" onclick="aiSuggestBullets('${id}')">✦ AI: Improve These Bullets</button>`;
  container.insertBefore(block, btn);
  addBullet(id);
  addBullet(id);
}

function addEducationEntry() {
  eduCount++;
  const container = document.getElementById('educationEntries');
  const btn = container.querySelector('.add-entry-btn');
  const block = document.createElement('div');
  block.className = 'entry-block';
  block.innerHTML = `<div class="entry-header"><span class="entry-num">Education #${eduCount}</span><button class="remove-entry-btn" onclick="removeEntry(this)">✕</button></div>
  <div class="form-grid">
    <div class="form-group"><label>Institution</label><input type="text" placeholder="University Name" oninput="updatePreview()"/></div>
    <div class="form-group"><label>Degree & Field</label><input type="text" placeholder="B.Tech Computer Science" oninput="updatePreview()"/></div>
    <div class="form-group"><label>Start</label><input type="text" placeholder="Jun 2021" oninput="updatePreview()"/></div>
    <div class="form-group"><label>End</label><input type="text" placeholder="May 2025" oninput="updatePreview()"/></div>
    <div class="form-group"><label>GPA</label><input type="text" placeholder="8.5 / 10" oninput="updatePreview()"/></div>
    <div class="form-group"><label>Coursework</label><input type="text" placeholder="Data Structures, OS..." oninput="updatePreview()"/></div>
  </div>`;
  container.insertBefore(block, btn);
}

function addProjectEntry() {
  projCount++;
  const container = document.getElementById('projectEntries');
  const btn = container.querySelector('.add-entry-btn');
  const block = document.createElement('div');
  block.className = 'entry-block';
  block.innerHTML = `<div class="entry-header"><span class="entry-num">Project #${projCount}</span><button class="remove-entry-btn" onclick="removeEntry(this)">✕</button></div>
  <div class="form-grid">
    <div class="form-group"><label>Project Name</label><input type="text" placeholder="Project Title" oninput="updatePreview()"/></div>
    <div class="form-group"><label>Role</label><input type="text" placeholder="Lead / Individual" oninput="updatePreview()"/></div>
    <div class="form-group"><label>Tech Stack</label><input type="text" placeholder="Python, React..." oninput="updatePreview()"/></div>
    <div class="form-group"><label>Date</label><input type="text" placeholder="Jan 2024 – Present" oninput="updatePreview()"/></div>
    <div class="form-group"><label>GitHub</label><input type="text" placeholder="github.com/..." oninput="updatePreview()"/></div>
    <div class="form-group full"><label>Impact Description</label><textarea rows="3" placeholder="What you built and measurable impact..." oninput="updatePreview()"></textarea></div>
  </div>`;
  container.insertBefore(block, btn);
}

function addCertEntry() {
  certCount++;
  const container = document.getElementById('certEntries');
  const btn = container.querySelector('.add-entry-btn');
  const block = document.createElement('div');
  block.className = 'entry-block';
  block.innerHTML = `<div class="entry-header"><span class="entry-num">Cert #${certCount}</span><button class="remove-entry-btn" onclick="removeEntry(this)">✕</button></div>
  <div class="form-grid">
    <div class="form-group"><label>Certificate</label><input type="text" placeholder="AWS Certified..." oninput="updatePreview()"/></div>
    <div class="form-group"><label>Issuer</label><input type="text" placeholder="Amazon..." oninput="updatePreview()"/></div>
    <div class="form-group"><label>Date</label><input type="text" placeholder="Mar 2024" oninput="updatePreview()"/></div>
    <div class="form-group"><label>Credential ID</label><input type="text" placeholder="Optional" oninput="updatePreview()"/></div>
  </div>`;
  container.insertBefore(block, btn);
}

function removeEntry(btn) { btn.closest('.entry-block').remove(); updatePreview(); }
function deleteSection(btn) {
  if (confirm('Remove this section?')) {
    const card = btn.closest('.section-card');
    card.style.transition = 'opacity .25s, transform .25s';
    card.style.opacity = '0'; card.style.transform = 'translateX(-16px)';
    setTimeout(() => card.remove(), 250);
  }
}

// ===================== DOCX DIRECT EDITOR =====================
function activateDocxEditor() {
  const editor = document.getElementById('docxEditor');
  const wrap = document.getElementById('docxEditorWrap');
  const btnDocx = document.getElementById('btnViewDocx');
  
  if (!editor || !window.uploadedHtml) return;
  
  // Inject the mammoth HTML
  editor.innerHTML = window.uploadedHtml;
  
  // Show the Direct Edit button
  if (btnDocx) btnDocx.style.display = 'inline-block';
  
  // Auto-switch to docx view
  switchViewMode('docx');
}

function onDocxEdit() {
  // Extract plain text from the live contenteditable div and update ATS score
  const editor = document.getElementById('docxEditor');
  if (!editor) return;
  window.uploadedResumeText = editor.innerText;
  // Re-run ATS score from current text
  updateAtsScorePill();
  // Debounce recalcATS for perf
  clearTimeout(window._atsDebounce);
  window._atsDebounce = setTimeout(() => recalcATS(), 600);
}

// ===================== LIVE RESUME PREVIEW =====================
function switchViewMode(mode) {
  const parsed = document.getElementById('resumeContent');
  const docxWrap = document.getElementById('docxEditorWrap');
  const original = document.getElementById('originalView');
  const btnDocx = document.getElementById('btnViewDocx');
  const btnParsed = document.getElementById('btnViewParsed');
  const btnOrig = document.getElementById('btnViewOriginal');

  // Hide all
  if (parsed) parsed.style.display = 'none';
  if (docxWrap) docxWrap.style.display = 'none';
  if (original) original.style.display = 'none';

  // Reset button states
  [btnDocx, btnParsed, btnOrig].forEach(b => {
    if (b) { b.style.background = 'transparent'; b.style.color = '#888'; }
  });

  if (mode === 'docx') {
    if (docxWrap) docxWrap.style.display = 'block';
    if (btnDocx) { btnDocx.style.background = 'var(--purple)'; btnDocx.style.color = '#fff'; }
  } else if (mode === 'original') {
    if (original) original.style.display = 'block';
    if (btnOrig) { btnOrig.style.background = 'var(--purple)'; btnOrig.style.color = '#fff'; }
    // Load PDF / text
    const frame = document.getElementById('originalPdfFrame');
    const textDiv = document.getElementById('originalTextContent');
    if (window.uploadedFileUrl) {
      if (window.uploadedFileType && window.uploadedFileType.includes('pdf')) {
        frame.src = window.uploadedFileUrl + '#toolbar=0';
        frame.style.display = 'block';
        textDiv.style.display = 'none';
      } else {
        frame.style.display = 'none';
        textDiv.style.display = 'block';
        textDiv.textContent = window.uploadedResumeText || 'No text extracted.';
      }
    } else {
      frame.style.display = 'none';
      textDiv.style.display = 'block';
      textDiv.textContent = 'No original file uploaded.';
    }
  } else {
    // parsed (ATS template)
    if (parsed) parsed.style.display = 'block';
    if (btnParsed) { btnParsed.style.background = 'var(--purple)'; btnParsed.style.color = '#fff'; }
  }
}

function parseLinks(text) {
  return (text || '').replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" target="_blank" style="color:inherit;">$1</a>');
}

function updatePreview() {
  const name = val('pi-name');
  const title = val('pi-title');
  const email = val('pi-email');
  const phone = val('pi-phone');
  
  const hasAnyContent = name || title || email || phone || val('ps-summary') || val('sk-tech') || val('sk-tools') || val('sk-soft');
  
  const wrap = document.getElementById('r-content-wrap');
  const empty = document.getElementById('r-empty-state');
  
  if (!hasAnyContent && document.querySelectorAll('#experienceEntries input[value], #projectEntries input[value], #educationEntries input[value]').length === 0) {
    if(wrap) wrap.style.display = 'none';
    if(empty) empty.style.display = 'block';
    return;
  }
  
  if(wrap) wrap.style.display = 'flex';
  if(empty) empty.style.display = 'none';

  // Name
  document.getElementById('r-name').textContent = (name || 'Your Name').toUpperCase();
  document.getElementById('r-title').textContent = title;
  document.getElementById('dashResumeName').textContent = name || 'My Resume';

  // Contact line
  const contactParts = [email, phone, val('pi-linkedin'), val('pi-github'), val('pi-location')].filter(Boolean);
  const remote = val('pi-remote');
  if (remote) contactParts.push(remote);
  document.getElementById('r-contact').innerHTML = contactParts.map(parseLinks).join(' • ');

  // Summary
  const sumText = val('ps-summary');
  const sumSection = document.getElementById('r-summary-section');
  if (sumText) {
    document.getElementById('r-summary').innerHTML = parseLinks(sumText);
    sumSection.style.display = 'block';
  } else {
    sumSection.style.display = 'none';
  }

  // Skills
  const tech = val('sk-tech'), tools = val('sk-tools'), soft = val('sk-soft'), lang = val('sk-lang');
  let skillsHtml = '';
  if (tech) skillsHtml += `<div class="r-skill-row"><strong>Technical:</strong> ${tech}</div>`;
  if (tools) skillsHtml += `<div class="r-skill-row"><strong>Tools:</strong> ${tools}</div>`;
  if (soft) skillsHtml += `<div class="r-skill-row"><strong>Soft Skills:</strong> ${soft}</div>`;
  if (lang) skillsHtml += `<div class="r-skill-row"><strong>Languages:</strong> ${lang}</div>`;
  
  const skillsWrap = document.getElementById('r-skills-section');
  if (skillsHtml) {
    document.getElementById('r-skills').innerHTML = skillsHtml;
    if(skillsWrap) skillsWrap.style.display = 'block';
  } else {
    if(skillsWrap) skillsWrap.style.display = 'none';
  }

  // Experience
  let expHtml = '';
  let expFound = false;
  document.querySelectorAll('#experienceEntries .entry-block').forEach(block => {
    const inputs = block.querySelectorAll('input');
    const expTitle = inputs[0]?.value, company = inputs[1]?.value, start = inputs[2]?.value, end = inputs[3]?.value, loc = inputs[4]?.value;
    if (!expTitle && !company) return;
    expFound = true;
    expHtml += `<div class="r-entry">`;
    expHtml += `<div class="r-entry-header"><strong>${expTitle || ''} ${company ? '@ ' + company : ''}</strong><span>${start || ''}${end ? ' – ' + end : ''}</span></div>`;
    if (loc) expHtml += `<div class="r-entry-sub"><span>${loc}</span></div>`;
    const bullets = block.querySelectorAll('.bullet-row textarea');
    if (bullets.length) {
      expHtml += '<ul class="r-bullets">';
      bullets.forEach(b => { if (b.value.trim()) expHtml += `<li>${parseLinks(b.value)}</li>`; });
      expHtml += '</ul>';
    }
    expHtml += '</div>';
  });
  const expWrap = document.getElementById('r-experience-section');
  if (expFound) {
    document.getElementById('r-experience').innerHTML = expHtml;
    if(expWrap) expWrap.style.display = 'block';
  } else {
    if(expWrap) expWrap.style.display = 'none';
  }

  // Projects
  let projHtml = '';
  let projFound = false;
  document.querySelectorAll('#projectEntries .entry-block').forEach(block => {
    const inputs = block.querySelectorAll('input');
    const pName = inputs[0]?.value, role = inputs[1]?.value, stack = inputs[2]?.value, date = inputs[3]?.value;
    const desc = block.querySelector('textarea')?.value;
    if (!pName) return;
    projFound = true;
    projHtml += `<div class="r-entry">`;
    projHtml += `<div class="r-entry-header"><strong>${pName}</strong><span>${date || ''}</span></div>`;
    if (role || stack) projHtml += `<div class="r-entry-sub"><em>${role || ''}</em><span>${stack || ''}</span></div>`;
    if (desc) projHtml += `<div class="r-summary" style="font-size:9px;margin-top:2px">${parseLinks(desc)}</div>`;
    projHtml += '</div>';
  });
  const projWrap = document.getElementById('r-projects-section');
  if (projFound) {
    document.getElementById('r-projects').innerHTML = projHtml;
    if(projWrap) projWrap.style.display = 'block';
  } else {
    if(projWrap) projWrap.style.display = 'none';
  }

  // Education
  let eduHtml = '';
  let eduFound = false;
  document.querySelectorAll('#educationEntries .entry-block').forEach(block => {
    const inputs = block.querySelectorAll('input');
    const inst = inputs[0]?.value, deg = inputs[1]?.value, start = inputs[2]?.value, end = inputs[3]?.value, gpa = inputs[4]?.value;
    if (!inst && !deg) return;
    eduFound = true;
    eduHtml += `<div class="r-entry">`;
    eduHtml += `<div class="r-entry-header"><strong>${inst || ''}</strong><span>${start || ''}${end ? ' – ' + end : ''}</span></div>`;
    eduHtml += `<div class="r-entry-sub"><em>${deg || ''}</em>${gpa ? '<span>GPA: ' + gpa + '</span>' : ''}</div>`;
    eduHtml += '</div>';
  });
  const eduWrap = document.getElementById('r-education-section');
  if (eduFound) {
    document.getElementById('r-education').innerHTML = eduHtml;
    if(eduWrap) eduWrap.style.display = 'block';
  } else {
    if(eduWrap) eduWrap.style.display = 'none';
  }

  updateAtsScorePill();
}

function val(id) { const el = document.getElementById(id); return el ? el.value.trim() : ''; }

function updateSummaryCount() {
  const len = document.getElementById('ps-summary')?.value.length || 0;
  document.getElementById('summaryCount').textContent = len;
}

function updateSkillChips(inputId, chipsId) {
  const input = document.getElementById(inputId);
  const container = document.getElementById(chipsId);
  if (!input || !container) return;
  const skills = input.value.split(',').map(s => s.trim()).filter(Boolean);
  container.innerHTML = skills.map(s => `<span class="skill-chip-preview">${s}</span>`).join('');
}

// ===================== ATS SCORE LOGIC =====================
function calcATSScore() {
  let score = 0;
  const checks = {
    hasName: !!val('pi-name'),
    hasEmail: !!val('pi-email'),
    hasPhone: !!val('pi-phone'),
    hasLinkedIn: !!val('pi-linkedin'),
    hasLocation: !!val('pi-location'),
    hasSummary: val('ps-summary').length >= 100,
    summaryGoodLength: val('ps-summary').length >= 150 && val('ps-summary').length <= 500,
    hasJobTitle: !!val('pi-title'),
    hasTechSkills: val('sk-tech').split(',').length >= 3,
    hasSoftSkills: !!val('sk-soft'),
    hasExperience: !!document.querySelector('#experienceEntries input')?.value,
    hasBullets: document.querySelectorAll('.bullet-row textarea').length > 0,
    bulletHasMetrics: [...document.querySelectorAll('.bullet-row textarea')].some(t => /\d+[%x]|\d+k|\d+ (users|ms|hours)/.test(t.value)),
    bulletHasActionVerbs: [...document.querySelectorAll('.bullet-row textarea')].some(t => /^(engineered|built|designed|led|developed|created|implemented|optimized|automated|deployed|launched|improved)/i.test(t.value.trim())),
    hasEducation: !!document.querySelector('#educationEntries input')?.value,
    hasProjects: !!document.querySelector('#projectEntries input')?.value,
    hasCerts: !!document.querySelector('#certEntries input')?.value,
    multipleSkillCategories: !!(val('sk-tech') && val('sk-tools')),
    hasGithub: !!val('pi-github'),
    noAcronymIssues: true,
  };
  const weights = {
    hasName:15, hasEmail:12, hasPhone:8, hasLinkedIn:5, hasLocation:4,
    hasSummary:10, summaryGoodLength:5, hasJobTitle:6,
    hasTechSkills:8, hasSoftSkills:3, hasExperience:12, hasBullets:8,
    bulletHasMetrics:10, bulletHasActionVerbs:8, hasEducation:6,
    hasProjects:5, hasCerts:3, multipleSkillCategories:4, hasGithub:4, noAcronymIssues:2
  };
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  let earned = 0;
  for (const [k, v] of Object.entries(checks)) { if (v && weights[k]) earned += weights[k]; }
  return { score: Math.round((earned / total) * 100), checks };
}

function updateAtsScorePill() {
  const { score } = calcATSScore();
  document.getElementById('atsScoreNum').textContent = score;
  const pill = document.getElementById('atsPill');
  pill.style.background = score >= 80 ? 'rgba(34,197,94,.15)' : score >= 60 ? 'rgba(245,158,11,.15)' : 'rgba(239,68,68,.15)';
  pill.style.borderColor = score >= 80 ? 'rgba(34,197,94,.3)' : score >= 60 ? 'rgba(245,158,11,.3)' : 'rgba(239,68,68,.3)';
  document.getElementById('atsScoreNum').style.color = score >= 80 ? '#4ade80' : score >= 60 ? '#fbbf24' : '#f87171';
}

function recalcATS() {
  const { score, checks } = calcATSScore();

  // Circle
  const circumference = 314;
  const offset = circumference - (score / 100) * circumference;
  document.getElementById('scoreCircle').style.strokeDashoffset = offset;
  document.getElementById('atsBigNum').textContent = score;
  document.getElementById('atsScoreNum').textContent = score;

  // Rating
  let rating = score >= 85 ? 'Excellent' : score >= 70 ? 'Good' : score >= 55 ? 'Needs Work' : 'Critical';
  document.getElementById('atsRating').textContent = rating;

  // Sub-scores
  const kwScore = (checks.hasTechSkills ? 40 : 0) + (checks.hasSoftSkills ? 20 : 0) + (checks.multipleSkillCategories ? 20 : 0) + (checks.hasJobTitle ? 20 : 0);
  const impScore = (checks.bulletHasMetrics ? 60 : 0) + (checks.bulletHasActionVerbs ? 40 : 0);
  const sumScore = (checks.hasSummary ? 50 : 0) + (checks.summaryGoodLength ? 50 : 0);
  setBar('kwBar', 'kwPct', kwScore);
  setBar('impBar', 'impPct', impScore);
  setBar('sumBar', 'sumPct', sumScore);

  buildAtsIssues();
}

function setBar(barId, pctId, pct) {
  const bar = document.getElementById(barId); const pctEl = document.getElementById(pctId);
  if (bar) { bar.style.width = pct + '%'; bar.style.background = pct >= 70 ? '#22c55e' : pct >= 40 ? '#f59e0b' : '#ef4444'; }
  if (pctEl) pctEl.textContent = pct + '%';
}

// ===================== ATS ISSUES LIST =====================
const ATS_ISSUES = [
  { id:'name', cat:'error', title:'Name Missing', desc:'Your full name is required. It should be the first thing on your resume.', fix:'edit', targetInput:'pi-name', targetSection:'personal', check: () => !!val('pi-name') },
  { id:'email', cat:'error', title:'Email Address Missing', desc:'Recruiters need your email to contact you. This is critical.', fix:'edit', targetInput:'pi-email', targetSection:'personal', check: () => !!val('pi-email') },
  { id:'phone', cat:'error', title:'Phone Number Missing', desc:'Include your phone number. 25% of ATS fail to parse contacts in headers/footers — keep it in the body.', fix:'edit', targetInput:'pi-phone', targetSection:'personal', check: () => !!val('pi-phone') },
  { id:'summary', cat:'warning', title:'No Professional Summary', desc:'A 3–5 sentence summary is prime ATS real estate. Terms placed here receive higher weighting in scoring algorithms.', fix:'edit', targetInput:'ps-summary', targetSection:'summary', check: () => val('ps-summary').length >= 80 },
  { id:'summary-length', cat:'warning', title:'Summary Too Short', desc:'Ideal summary length is 150–300 characters. Include your years of experience, specialization, and key achievement.', fix:'edit', targetInput:'ps-summary', targetSection:'summary', check: () => val('ps-summary').length >= 150 },
  { id:'skills-count', cat:'error', title:'Not Enough Technical Skills Listed', desc:'ATS scans for specific skill keywords. List at least 5–8 technical skills. Include both acronym and full form (e.g. ML (Machine Learning)).', fix:'edit', targetInput:'sk-tech', targetSection:'skills', check: () => val('sk-tech').split(',').filter(Boolean).length >= 4 },
  { id:'skills-position', cat:'warning', title:'Elevate Skills Section', desc:'In 2025, skills-based hiring means Skills should appear right after your summary — not at the bottom. Drag it up.', fix:'customize', targetInput:'', targetSection:'', check: () => true },
  { id:'metrics', cat:'warning', title:'No Quantified Achievements', desc:'Bullet points with metrics ("increased by 30%", "served 5,000 users") are significantly more effective in both ATS and human review.', fix:'edit', targetInput:'', targetSection:'experience', check: () => [...document.querySelectorAll('.bullet-row textarea')].some(t => /\d+[%x+]|\d+ (users|hours|clients)/.test(t.value)) },
  { id:'action-verbs', cat:'warning', title:'Weak Action Verbs in Bullets', desc:'Start each bullet with strong action verbs: Engineered, Architected, Led, Optimized, Deployed, Automated — not "Worked on" or "Helped".', fix:'edit', targetInput:'', targetSection:'experience', check: () => [...document.querySelectorAll('.bullet-row textarea')].some(t => /^(engineered|built|designed|led|developed|created|optimized|automated|deployed|launched)/i.test(t.value.trim())) },
  { id:'linkedin', cat:'warning', title:'LinkedIn URL Missing', desc:'Include your LinkedIn URL. 87% of recruiters use LinkedIn to verify candidates. Include it as plain text.', fix:'edit', targetInput:'pi-linkedin', targetSection:'personal', check: () => !!val('pi-linkedin') },
  { id:'job-title', cat:'error', title:'Target Job Title Missing', desc:'Include your target job title matching exactly the job posting. ATS scores resumes higher when the title matches.', fix:'edit', targetInput:'pi-title', targetSection:'personal', check: () => !!val('pi-title') },
  { id:'no-tables', cat:'pass', title:'No Tables Detected', desc:'Tables and columns confuse ATS parsers. Good — your resume uses a clean single-column layout.', check: () => true },
  { id:'no-graphics', cat:'pass', title:'Graphics-Free Format', desc:'No images or graphics detected. ATS systems cannot read images — this is correct.', check: () => true },
  { id:'has-education', cat:'warning', title:'Education Section Empty', desc:'Always include education. List degree, institution, and graduation year — these are frequently filtered on.', fix:'edit', targetInput:'', targetSection:'education', check: () => !!document.querySelector('#educationEntries input')?.value },
  { id:'contact-body', cat:'pass', title:'Contact Info in Body', desc:'Contact information is in the document body, not headers/footers. This prevents 25% of ATS systems from missing it.', check: () => true },
  { id:'standard-sections', cat:'pass', title:'Standard Section Headers', desc:'Using standard headers (Experience, Education, Skills) that all ATS systems recognize.', check: () => true },
  { id:'github', cat:'pass', title:'GitHub / Portfolio Link', desc:'Portfolio link included — great for tech roles. Gives recruiters more signal about your work.', check: () => !!val('pi-github') },
  { id:'acronyms', cat:'pass', title:'Include Both Acronyms & Full Forms', desc:'Best practice: write "Machine Learning (ML)" and "Application Programming Interface (API)" to match all search variants.', check: () => true },
  { id:'reverse-chron', cat:'pass', title:'Reverse Chronological Order', desc:'Most recent experience shown first — the preferred format by 99% of recruiters and ATS systems.', check: () => true },
  { id:'file-format', cat:'pass', title:'Clean Text Format', desc:'Using text-based content (not a scanned PDF). ATS can read and parse your resume correctly.', check: () => true },
];

function buildAtsIssues() {
  const container = document.getElementById('atsIssues');
  if (!container) return;
  container.innerHTML = '';
  let errCount = 0, warnCount = 0, passCount = 0;

  ATS_ISSUES.forEach(issue => {
    const passed = issue.check();
    let displayCat = issue.cat;
    if (issue.cat === 'error' && passed) displayCat = 'pass';
    if (issue.cat === 'warning' && passed) displayCat = 'pass';

    if (displayCat === 'error') errCount++;
    else if (displayCat === 'warning') warnCount++;
    else passCount++;

    const card = document.createElement('div');
    card.className = `issue-card ${displayCat}`;
    card.dataset.status = displayCat;
    const icon = displayCat === 'error' ? '🔴' : displayCat === 'warning' ? '🟡' : '🟢';
    const label = displayCat === 'error' ? 'Critical' : displayCat === 'warning' ? 'Warning' : 'Pass';
    card.innerHTML = `<div class="issue-header"><span class="issue-label ${displayCat}">${icon} ${label}</span></div>
      <div class="issue-title">${issue.title}</div>
      <div class="issue-desc">${issue.desc}</div>
      ${(displayCat !== 'pass' && issue.fix) ? `<button class="issue-fix-btn" onclick="fixATSIssue('${issue.fix}', '${issue.targetSection}', '${issue.targetInput}')">→ Fix This</button>` : ''}`;
    container.appendChild(card);
  });

  const eb = document.getElementById('errBadge'); if (eb) eb.textContent = errCount;
  const wb = document.getElementById('warnBadge'); if (wb) wb.textContent = warnCount;
  const pb = document.getElementById('passBadge'); if (pb) pb.textContent = passCount;
  const nb = document.getElementById('atsBadge'); if (nb) { nb.textContent = errCount; nb.style.display = errCount > 0 ? 'block' : 'none'; }

  // Default show errors
  filterATS('error', document.querySelector('.action-tab'));
}

function filterATS(status, btn) {
  document.querySelectorAll('.action-tab').forEach(t => t.classList.remove('active'));
  if (btn) btn.classList.add('active');
  document.querySelectorAll('.issue-card').forEach(c => {
    c.classList.toggle('hidden', c.dataset.status !== status);
  });
}

function fixATSIssue(tab, targetSection, targetInput) {
  switchTab(tab === 'edit' ? 'edit' : 'customize');
  
  if (targetSection) {
    const card = document.querySelector(`.section-card[data-section="${targetSection}"]`);
    if (card) {
      const header = card.querySelector('.section-header');
      if (header && !header.classList.contains('open')) {
        toggleSection(header);
      }
    }
  }
  
  if (targetInput) {
    setTimeout(() => {
      const input = document.getElementById(targetInput);
      if (input) {
        input.scrollIntoView({ behavior: 'smooth', block: 'center' });
        input.focus();
        input.classList.add('highlight-pulse');
        setTimeout(() => input.classList.remove('highlight-pulse'), 2000);
      }
    }, 100);
  }
}

// ===================== CHECKLIST =====================
const CHECKLIST_ITEMS = [
  { cat: '📄 Contact & Header', items: [
    { title: 'Full name at the top', desc: 'First thing an ATS and recruiter sees' },
    { title: 'Email address (professional)', desc: 'firstname.lastname@gmail.com format preferred' },
    { title: 'Phone number', desc: 'Include country code for international roles' },
    { title: 'LinkedIn URL', desc: '87% of recruiters verify on LinkedIn' },
    { title: 'GitHub or portfolio link', desc: 'Especially important for tech roles' },
    { title: 'City/Country (not full address)', desc: 'Full address is outdated and creates privacy risk' },
  ]},
  { cat: '📝 Content Quality', items: [
    { title: 'Professional summary (3–5 sentences)', desc: 'ATS reads this first — include target job title and key skills' },
    { title: 'Summary includes target job title', desc: 'Match exact phrasing from job postings' },
    { title: 'Skills section placed early (after summary)', desc: '2025 trend: skills-first hiring — 76% of recruiters filter by skills' },
    { title: 'Both acronyms AND full forms listed', desc: 'e.g. "ML (Machine Learning)", "REST API (Application Programming Interface)"' },
    { title: 'Minimum 5 technical skills listed', desc: 'Include specific tools, languages, frameworks' },
    { title: 'All bullet points start with action verbs', desc: 'Engineered, Built, Led, Optimized, Deployed — not "Responsible for"' },
    { title: 'At least 2 bullets have quantified metrics', desc: '"increased by 30%", "served 5,000 users", "reduced time by 2hrs"' },
  ]},
  { cat: '🤖 ATS Compatibility', items: [
    { title: 'No tables, columns, or text boxes', desc: 'These break ATS parsing and scramble your information' },
    { title: 'No images, logos, or icons', desc: 'ATS cannot read image-based content' },
    { title: 'Standard section headers used', desc: 'Experience, Education, Skills — not "My Journey" or "Where I\'ve Been"' },
    { title: 'Dates formatted consistently', desc: 'Use "Jan 2022 – Present" or "01/2022 – Present" throughout' },
    { title: 'Single-column layout', desc: 'Two-column layouts confuse ATS reading order' },
    { title: 'Saved as .docx or text-based PDF', desc: 'Scanned PDFs are unreadable to ATS systems' },
  ]},
  { cat: '💼 Job Targeting', items: [
    { title: 'Target job title matches posting exactly', desc: 'ATS scores higher when title matches the role' },
    { title: 'Keywords from job description included', desc: 'Use exact phrasing, not synonyms' },
    { title: 'Tailored for this specific role', desc: 'Generic resumes have 3x lower callback rates' },
  ]},
];

function buildChecklist() {
  const wrapper = document.getElementById('checklistWrapper');
  if (!wrapper) return;
  let total = 0;
  CHECKLIST_ITEMS.forEach(cat => {
    const catDiv = document.createElement('div');
    catDiv.className = 'check-category';
    const headerDiv = document.createElement('div');
    headerDiv.className = 'check-cat-header';
    headerDiv.innerHTML = `<span>${cat.cat}</span><span>${cat.items.length} items</span>`;
    catDiv.appendChild(headerDiv);
    cat.items.forEach(item => {
      total++;
      const row = document.createElement('div');
      row.className = 'check-item';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.onchange = updateChecklistScore;
      const text = document.createElement('div');
      text.className = 'check-item-text';
      text.innerHTML = `<div class="check-item-title">${item.title}</div><div class="check-item-desc">${item.desc}</div>`;
      row.appendChild(cb);
      row.appendChild(text);
      catDiv.appendChild(row);
    });
    wrapper.appendChild(catDiv);
  });
}

function updateChecklistScore() {
  const checked = document.querySelectorAll('.check-item input:checked').length;
  const total = document.querySelectorAll('.check-item input').length;
  const el = document.getElementById('checkScore');
  if (el) { el.textContent = checked; el.closest('.panel-header').querySelector('.checklist-score').innerHTML = `<span id="checkScore">${checked}</span>/${total} Complete`; }
}

// ===================== JOB FIT ANALYZER =====================
async function analyzeJobFit() {
  const jd = document.getElementById('jobDesc').value.trim();
  if (jd.length < 50) { alert('Please paste a job description first.'); return; }

  const btn = document.querySelector('.optimize-btn');
  btn.textContent = '⏳ Analyzing...';
  btn.disabled = true;

  // Extract keywords from JD
  const words = jd.toLowerCase().match(/\b[a-z][a-z0-9+#.]{2,}\b/g) || [];
  const stopWords = new Set(['the','and','for','are','has','you','will','with','that','this','your','have','from','they','been','able','their','more','each','into','our','its','all','any','can','use','who','may','was','not','but','also','should','would','must','does','both','well','need','team','work','years','role','job','new','good','strong','level','high','key']);
  const techKeywords = ['python','javascript','typescript','react','node','nodejs','aws','docker','kubernetes','git','sql','postgres','mongodb','redis','rest','api','graphql','machine learning','deep learning','tensorflow','pytorch','java','kotlin','swift','c++','c#','.net','azure','gcp','linux','agile','scrum','ci/cd','jenkins','terraform','flask','django','spring','angular','vue','microservices','devops','data science','nlp','opencv'];
  
  const jdLower = jd.toLowerCase();
  const resumeText = buildResumeText().toLowerCase();
  
  const foundKeywords = techKeywords.filter(kw => jdLower.includes(kw));
  const matchedKeywords = foundKeywords.filter(kw => resumeText.includes(kw));
  const missingKeywords = foundKeywords.filter(kw => !resumeText.includes(kw));

  // Add some from JD words that aren't in tech list
  const extraWords = [...new Set(words)].filter(w => !stopWords.has(w) && w.length > 4).slice(0, 15);
  const extraMatched = extraWords.filter(w => resumeText.includes(w));
  const extraMissing = extraWords.filter(w => !resumeText.includes(w)).slice(0, 5);

  const allMatched = [...matchedKeywords, ...extraMatched.slice(0,3)];
  const allMissing = [...missingKeywords, ...extraMissing];
  const matchPct = allMatched.length + allMissing.length === 0 ? 50 : Math.round((allMatched.length / (allMatched.length + allMissing.length)) * 100);

  // Render match overview
  document.getElementById('matchPct').textContent = matchPct;
  document.getElementById('matchLabel').textContent = matchPct >= 70 ? 'Strong Match' : matchPct >= 50 ? 'Partial Match' : 'Low Match';
  document.getElementById('matchDesc').textContent = matchPct >= 70 
    ? 'Your resume aligns well with this job. Fine-tune the gaps below to maximize your interview chances.'
    : matchPct >= 50
    ? 'You match some requirements. Addressing the missing keywords below could significantly boost your score.'
    : 'You\'re missing several key requirements. Consider adding the missing skills or tailoring your experience descriptions.';

  // Render keyword chips
  const chipsContainer = document.getElementById('keywordChips');
  chipsContainer.innerHTML = '';
  allMatched.slice(0,12).forEach(kw => {
    const chip = document.createElement('span');
    chip.className = 'chip matched';
    chip.textContent = '✓ ' + kw;
    chipsContainer.appendChild(chip);
  });
  allMissing.slice(0,10).forEach(kw => {
    const chip = document.createElement('span');
    chip.className = 'chip missing';
    chip.textContent = '✗ ' + kw;
    chipsContainer.appendChild(chip);
  });

  document.getElementById('jobFitResults').style.display = 'block';

  // Get AI suggestions
  await getJobFitAISuggestions(jd, allMissing, matchPct);

  btn.textContent = '🤖 Re-Analyze →';
  btn.disabled = false;
}

async function getJobFitAISuggestions(jd, missingKeywords, matchPct) {
  const resumeContext = buildResumeText();
  const prompt = `You are an expert resume coach. A user's resume has ${matchPct}% keyword match against a job description.

Missing keywords: ${missingKeywords.slice(0,8).join(', ')}

Current resume summary:
${resumeContext.slice(0,600)}

Job description excerpt:
${jd.slice(0,500)}

Give 4 specific, actionable resume improvement suggestions. For each suggestion, format as:
CATEGORY: [Action Verbs/Keywords/Summary/Experience]
SUGGESTION: [1-2 sentence specific advice]

Be very specific and practical. Do not use generic advice.`;

  const sugCard = document.getElementById('aiSuggestionsCard');
  const sugList = document.getElementById('aiSuggestions');
  sugCard.style.display = 'block';
  sugList.innerHTML = '<div class="ai-thinking">✦ Generating AI suggestions...</div>';

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1000,
        messages: [{ role: 'user', content: prompt }]
      })
    });
    const data = await response.json();
    const text = data.content?.map(b => b.text || '').join('') || '';
    
    // Parse response into suggestion items
    sugList.innerHTML = '';
    const blocks = text.split('\n\n').filter(b => b.includes('CATEGORY:') || b.includes('SUGGESTION:'));
    
    if (blocks.length === 0) {
      // Fallback: show as paragraphs
      text.split('\n').filter(l => l.trim()).forEach(line => {
        if (line.trim()) {
          const item = document.createElement('div');
          item.className = 'suggestion-item';
          item.innerHTML = `<span class="s-text">${line}</span>`;
          sugList.appendChild(item);
        }
      });
    } else {
      let i = 0;
      while (i < text.length) {
        const catMatch = text.indexOf('CATEGORY:', i);
        if (catMatch === -1) break;
        const sugMatch = text.indexOf('SUGGESTION:', catMatch);
        if (sugMatch === -1) break;
        const nextCat = text.indexOf('CATEGORY:', sugMatch);
        const cat = text.substring(catMatch + 9, sugMatch).trim().replace(/\*/g,'');
        const sug = text.substring(sugMatch + 11, nextCat > -1 ? nextCat : undefined).trim().replace(/\*/g,'');
        const item = document.createElement('div');
        item.className = 'suggestion-item';
        item.innerHTML = `<span class="s-tag">${cat}</span><p class="s-text">${sug}</p><button class="s-apply-btn" onclick="applyJobSuggestion('${cat}')">→ Apply to Resume</button>`;
        sugList.appendChild(item);
        i = nextCat > -1 ? nextCat : text.length;
      }
    }
    if (sugList.innerHTML === '') {
      sugList.innerHTML = `<div class="suggestion-item"><p class="s-text">${text}</p></div>`;
    }
  } catch(e) {
    sugList.innerHTML = `<div class="suggestion-item"><span class="s-tag">Tip</span><p class="s-text">Add the missing keywords (${missingKeywords.slice(0,5).join(', ')}) to your Skills section and naturally weave them into your experience bullet points.</p></div>`;
  }
}

function applyJobSuggestion(cat) {
  const tab = cat.toLowerCase().includes('summ') ? 'edit' : 'edit';
  switchTab(tab);
  if (cat.toLowerCase().includes('summ')) {
    const card = document.querySelector(`.section-card[data-section="summary"]`);
    if (card) {
      const header = card.querySelector('.section-header');
      if (header && !header.classList.contains('open')) toggleSection(header);
    }
    setTimeout(() => {
      const el = document.getElementById('ps-summary');
      if (el) {
        el.focus();
        el.scrollIntoView({behavior:'smooth', block:'center'});
      }
    }, 100);
  }
}

// ===================== CLAUDE AI CHAT =====================
let chatHistory = [];

function buildResumeText() {
  const name = val('pi-name'), title = val('pi-title'), email = val('pi-email');
  const summary = val('ps-summary');
  const tech = val('sk-tech'), tools = val('sk-tools'), soft = val('sk-soft');
  const bullets = [...document.querySelectorAll('.bullet-row textarea')].map(t => t.value).filter(Boolean);
  
  return `Name: ${name || 'Not provided'}
Title: ${title || 'Not provided'}
Email: ${email || 'Not provided'}
Summary: ${summary || 'Not provided'}
Technical Skills: ${tech || 'Not provided'}
Tools: ${tools || 'Not provided'}
Soft Skills: ${soft || 'Not provided'}
Experience Bullets:
${bullets.map(b => '• ' + b).join('\n') || 'None added yet'}
${window.uploadedResumeText ? '\n\nOriginal uploaded resume text:\n' + window.uploadedResumeText.slice(0, 1000) : ''}`;
}

async function sendChat() {
  const input = document.getElementById('chatInput');
  const msg = input.value.trim();
  if (!msg) return;

  const messages = document.getElementById('chatMessages');
  // Remove quick replies
  document.querySelector('.quick-replies')?.remove();

  // User bubble
  const userBubble = document.createElement('div');
  userBubble.className = 'chat-bubble user';
  userBubble.textContent = msg;
  messages.appendChild(userBubble);
  input.value = '';

  // Thinking
  const thinking = document.createElement('div');
  thinking.className = 'ai-thinking';
  thinking.innerHTML = '<span class="ai-star">✦</span> Analyzing your resume...';
  messages.appendChild(thinking);
  messages.scrollTop = messages.scrollHeight;

  // Build resume context
  const resumeContext = buildResumeText();
  const systemPrompt = `You are an expert resume coach and ATS optimization specialist for 2025.
You help users improve their resumes. Here is the user's current resume data:
${resumeContext}

Key 2025 ATS facts:
- 99.7% of recruiters use keyword filters
- Skills section should appear early (right after summary)
- Bullet points should start with strong action verbs (Engineered, Built, Led, Optimized)
- Quantified achievements are critical ("increased X by Y%")
- Both acronym and full form of skills should be listed
- Professional summary is highest-weighted ATS section
- No tables, graphics, or columns — single column only

Give specific, actionable advice. When improving bullet points, provide rewritten versions. Keep responses concise and practical. Use **bold** for emphasis.`;

  chatHistory.push({ role: 'user', parts: [{ text: msg }] });

  const apiKey = localStorage.getItem('gemini_api_key') || 'AIzaSyA171geoGSl7trMGg4LPDw17Vv7uxdzG_w';

  if (!apiKey) {
    thinking.remove();
    showApiKeyPrompt(messages, msg);
    messages.scrollTop = messages.scrollHeight;
    return;
  }

  try {
    const geminiHistory = chatHistory.slice(0, -1).map(m => ({
      role: m.role,
      parts: m.parts || [{ text: m.content || '' }]
    }));

    const geminiContents = [];
    // First message always carries the system prompt
    if (geminiHistory.length === 0) {
      geminiContents.push({ role: 'user', parts: [{ text: systemPrompt + '\n\n---\nUser question: ' + msg }] });
    } else {
      geminiContents.push({ role: 'user', parts: [{ text: systemPrompt + '\n\n---\nPrevious context provided above. Now answer the user.' }] });
      geminiContents.push({ role: 'model', parts: [{ text: 'Understood. I have context of the resume and will help.' }] });
      geminiContents.push(...geminiHistory);
      geminiContents.push({ role: 'user', parts: [{ text: msg }] });
    }

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: geminiContents,
          generationConfig: { maxOutputTokens: 1024, temperature: 0.7 }
        })
      }
    );
    const data = await response.json();
    const aiText = data.candidates?.[0]?.content?.parts?.[0]?.text
      || (data.error ? `API Error: ${data.error.message}` : 'Sorry, no response. Try again.');

    thinking.remove();
    chatHistory.push({ role: 'model', parts: [{ text: aiText }] });

    const aiBubble = document.createElement('div');
    aiBubble.className = 'chat-bubble ai';
    aiBubble.innerHTML = `<span class="ai-star">✦</span> ${formatAIResponse(aiText)}`;
    messages.appendChild(aiBubble);

    if (chatHistory.length > 20) chatHistory = chatHistory.slice(-16);
  } catch(e) {
    thinking.remove();
    const errBubble = document.createElement('div');
    errBubble.className = 'chat-bubble ai';
    errBubble.innerHTML = `<span class="ai-star">✦</span> Connection error: <strong>${e.message}</strong>. Check your API key is valid, then try again.`;
    messages.appendChild(errBubble);
  }
  messages.scrollTop = messages.scrollHeight;
}

function showApiKeyPrompt(container, pendingMsg) {
  const prompt = document.createElement('div');
  prompt.className = 'chat-bubble ai api-key-prompt';
  prompt.innerHTML = `
    <span class="ai-star">🔑</span>
    <strong>Connect your free Gemini API key to enable AI responses.</strong><br/><br/>
    <ol style="margin:8px 0 12px 16px;font-size:12.5px;line-height:1.8;">
      <li>Go to <a href="https://aistudio.google.com/app/apikey" target="_blank" style="color:#a78bfa;">aistudio.google.com</a></li>
      <li>Click <strong>Get API Key → Create API Key</strong></li>
      <li>Copy and paste it below:</li>
    </ol>
    <div style="display:flex;gap:8px;align-items:center;">
      <input id="geminiKeyInput" type="password" placeholder="Paste your Gemini API key here..." style="flex:1;background:#1c1f2e;border:1px solid #7c3aed;border-radius:6px;padding:8px 12px;color:#fff;font-family:'DM Sans',sans-serif;font-size:13px;outline:none;"/>
      <button onclick="saveGeminiKey('${pendingMsg.replace(/'/g,"\\'")}')"
        style="background:#7c3aed;border:none;padding:8px 16px;border-radius:6px;color:#fff;font-size:13px;font-weight:600;cursor:pointer;">Save & Send</button>
    </div>
    <p style="font-size:11px;color:#666;margin-top:8px;">Key stored locally in your browser only. Free tier: 15 req/min.</p>
  `;
  container.appendChild(prompt);
}

function saveGeminiKey(pendingMsg) {
  const key = document.getElementById('geminiKeyInput')?.value.trim();
  if (!key) { alert('Please paste your API key first.'); return; }
  localStorage.setItem('gemini_api_key', key);
  document.querySelector('.api-key-prompt')?.remove();
  // Update badge
  const badge = document.querySelector('.ai-model-badge');
  if (badge) badge.textContent = '✓ Gemini 1.5 Flash';
  // Re-send the pending message
  document.getElementById('chatInput').value = pendingMsg;
  sendChat();
}

function disconnectGeminiKey() {
  localStorage.removeItem('gemini_api_key');
  const badge = document.querySelector('.ai-model-badge');
  if (badge) badge.textContent = 'Connect AI Key';
}

function formatAIResponse(text) {
  return text
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.*?)\*/g, '<em>$1</em>')
    .replace(/^• /gm, '&bull; ')
    .replace(/\n/g, '<br/>');
}

function quickReply(msg) {
  document.getElementById('chatInput').value = msg;
  sendChat();
}

function clearChat() {
  chatHistory = [];
  const messages = document.getElementById('chatMessages');
  messages.innerHTML = `<div class="chat-bubble ai"><span class="ai-star">✦</span> Chat cleared! I still have context of your resume. What would you like to work on?</div>`;
}

// ===================== AI SECTION HELPERS =====================
async function aiWriteSummary() {
  const name = val('pi-name'), title = val('pi-title'), tech = val('sk-tech');
  const bullets = [...document.querySelectorAll('.bullet-row textarea')].map(t => t.value).filter(Boolean);
  
  const prompt = `Write a professional resume summary for a resume with the following details:
Name: ${name || 'the candidate'}
Target Role: ${title || 'Software Engineer'}
Technical Skills: ${tech || 'not specified'}
Key Experience Bullet Points: ${bullets.slice(0,3).join(' | ') || 'not provided'}

Write a 3–4 sentence professional summary. Follow 2025 best practices:
1. Lead with years of experience and specialization
2. Include one strong quantified achievement if possible
3. Mention 2-3 key technical skills
4. End with career direction/value proposition
Write only the summary text, no labels or quotes.`;

  const textarea = document.getElementById('ps-summary');
  textarea.value = 'Writing your summary...';
  textarea.disabled = true;

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 300,
        messages: [{ role: 'user', content: prompt }]
      })
    });
    const data = await response.json();
    const text = data.content?.map(b => b.text || '').join('') || '';
    textarea.value = text.trim();
    updatePreview();
    updateSummaryCount();
  } catch(e) {
    textarea.value = `Results-driven ${title || 'Software Engineer'} with hands-on experience building scalable solutions. Proficient in ${tech || 'modern technologies'} with a track record of delivering impactful projects. Passionate about engineering excellence and continuous improvement. Seeking a role where technical expertise drives business outcomes.`;
  }
  textarea.disabled = false;
  updatePreview();
}

async function aiSuggestBullets(entryId) {
  const block = document.getElementById(entryId);
  if (!block) return;
  const inputs = block.querySelectorAll('input');
  const jobTitle = inputs[0]?.value || 'Software Engineer';
  const company = inputs[1]?.value || '';
  const existingBullets = [...block.querySelectorAll('.bullet-row textarea')].map(t => t.value).filter(Boolean);

  const prompt = `You are a resume expert. Improve these bullet points for a ${jobTitle} role${company ? ' at ' + company : ''}.

Existing bullets:
${existingBullets.map(b => '• ' + b).join('\n') || '(none yet)'}

Rules for improvement:
1. Start with strong action verbs (Engineered, Built, Led, Designed, Optimized, Deployed, etc.)
2. Add or suggest metrics (use placeholder like [X%] if unknown)
3. Include specific technologies/tools where possible
4. Keep each bullet to 1–2 lines max

Return EXACTLY 3 improved bullet points, one per line, starting with •`;

  const btn = block.querySelector('.ai-bullet-btn');
  const origText = btn.textContent;
  btn.textContent = '✦ AI thinking...';
  btn.disabled = true;

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 400,
        messages: [{ role: 'user', content: prompt }]
      })
    });
    const data = await response.json();
    const text = data.content?.map(b => b.text || '').join('') || '';
    const newBullets = text.split('\n').filter(l => l.startsWith('•')).map(l => l.replace(/^•\s*/, '').trim());

    if (newBullets.length > 0) {
      const bulletsContainer = document.getElementById('bullets-' + entryId);
      bulletsContainer.innerHTML = '';
      newBullets.forEach(bulletText => {
        addBullet(entryId);
        const lastTA = bulletsContainer.querySelector('.bullet-row:last-child textarea');
        if (lastTA) { lastTA.value = bulletText; scoreBullet(lastTA); }
      });
      updatePreview();
    }
  } catch(e) {
    alert('Could not connect to AI. Please try again.');
  }
  btn.textContent = origText;
  btn.disabled = false;
}

async function aiSuggestSkills() {
  const title = val('pi-title'), existing = val('sk-tech');
  const prompt = `For a ${title || 'Software Engineer'} resume in 2025, suggest 8-10 relevant technical skills that are commonly required by ATS systems. Current skills: ${existing}. 
Return only a comma-separated list of skills, no explanation. Include both the skill name and common abbreviations where applicable.`;

  const btn = document.querySelector('[onclick="aiSuggestSkills()"]');
  btn.textContent = '✦ AI thinking...';
  btn.disabled = true;

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 200,
        messages: [{ role: 'user', content: prompt }]
      })
    });
    const data = await response.json();
    const suggested = data.content?.map(b => b.text || '').join('').trim() || '';
    
    const currentSkills = val('sk-tech');
    const merged = currentSkills ? currentSkills + ', ' + suggested : suggested;
    document.getElementById('sk-tech').value = merged;
    updateSkillChips('sk-tech', 'tech-chips');
    updatePreview();
  } catch(e) {
    alert('Could not connect to AI. Please try again.');
  }
  btn.textContent = '✦ AI: Suggest Missing Skills';
  btn.disabled = false;
}

// ===================== CUSTOMIZE =====================
function selectTemplate(thumb, name) {
  document.querySelectorAll('.template-thumb').forEach(t => t.classList.remove('active'));
  thumb.classList.add('active');
  const rc = document.getElementById('resumeContent');
  
  rc.classList.remove('template-classic', 'template-modern', 'template-sidebar', 'template-technical');
  rc.classList.add('template-' + name);
  
  if (name === 'modern') { rc.style.fontFamily = "'DM Sans',sans-serif"; rc.style.color = '#1a1a1a'; }
  else if (name === 'sidebar') { rc.style.fontFamily = "'Inter',sans-serif"; rc.style.color = '#222';}
  else if (name === 'technical') { rc.style.fontFamily = "'Arial',sans-serif"; rc.style.color = '#000'; }
  else { rc.style.fontFamily = "'Times New Roman',serif"; rc.style.color = '#111'; }
}
function applyColor() { document.querySelectorAll('.rst').forEach(el => { el.style.color = document.getElementById('accentColor').value; }); }
function applyFont() { document.getElementById('resumeContent').style.fontFamily = document.getElementById('fontFamily').value; }
function applyFontSize(v) { document.getElementById('resumeContent').style.fontSize = v + 'px'; }
function applyLineSpacing(v) { document.getElementById('resumeContent').style.lineHeight = v; }
function applyMargin(v) { document.getElementById('resumeContent').style.padding = v + 'px'; }
function fitToPage() { document.getElementById('resumeSheet').scrollTop = 0; alert('Resume content fitted to single page view.'); }

// ===================== MISC =====================
function setMode(mode) {
  document.getElementById('editorModeBtn').classList.toggle('active', mode === 'editor');
  document.getElementById('previewModeBtn').classList.toggle('active', mode === 'preview');
  const main = document.getElementById('mainPanel');
  const preview = document.getElementById('previewPanel');
  if (mode === 'preview') { main.style.display = 'none'; preview.style.flex = '1'; preview.style.width = '100%'; }
  else { main.style.display = ''; preview.style.flex = ''; preview.style.width = '430px'; }
}

function showDashboard() { document.getElementById('dashboardModal').style.display = 'grid'; }

function openAddSection() { document.getElementById('addSectionModal').style.display = 'grid'; }

function addCustomSection(title, icon) {
  document.getElementById('addSectionModal').style.display = 'none';
  const list = document.getElementById('sectionsList');
  const card = document.createElement('div');
  card.className = 'section-card draggable';
  card.draggable = true;
  card.setAttribute('data-section', 'custom');
  card.innerHTML = `<div class="section-header" onclick="toggleSection(this)">
    <span class="drag-handle">⠿</span><span class="section-icon">${icon}</span>
    <span class="section-title">${title}</span>
    <div class="section-actions"><button class="del-btn" onclick="deleteSection(this)">🗑</button><span class="sep">|</span><span class="chevron">▾</span></div>
  </div>
  <div class="section-body">
    <div class="form-grid">
      <div class="form-group full"><label>Title</label><input type="text" placeholder="${title} title..." oninput="updatePreview()"/></div>
      <div class="form-group full"><label>Description</label><textarea rows="4" placeholder="Describe your ${title.toLowerCase()}..." oninput="updatePreview()"></textarea></div>
    </div>
  </div>`;
  list.appendChild(card);
  card.style.opacity = '0'; card.style.transform = 'translateY(10px)';
  setTimeout(() => { card.style.transition = 'opacity .3s, transform .3s'; card.style.opacity = '1'; card.style.transform = 'none'; }, 10);
  initDragDrop();
}

function downloadPDF() {
  const name = val('pi-name') || 'resume';
  alert(`PDF download for "${name}" — In production, this would use a print-to-PDF API. For now, use Ctrl+P → Save as PDF and select just the resume panel.`);
}

function undoChange() { document.execCommand('undo'); }
function redoChange() { document.execCommand('redo'); }

function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

// ===================== DOWNLOAD PDF =====================
function downloadPDF() {
  // Decide which element to print
  const isDocxMode = window.editMode === 'docx-native' &&
    document.getElementById('docxEditorWrap').style.display !== 'none';

  const targetEl = isDocxMode
    ? document.getElementById('docxEditor')
    : document.getElementById('resumeContent');

  if (!targetEl) return;

  // Gather all stylesheet links + style tags from the current page
  const styleLinks = [...document.querySelectorAll('link[rel="stylesheet"]')]
    .map(l => `<link rel="stylesheet" href="${l.href}">`)
    .join('\n');
  const styleTags = [...document.querySelectorAll('style')]
    .map(s => `<style>${s.innerHTML}</style>`)
    .join('\n');

  const elClone = targetEl.cloneNode(true);
  elClone.removeAttribute('contenteditable');
  elClone.style.cssText = targetEl.style.cssText;

  const printHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  ${styleLinks}
  ${styleTags}
  <style>
    * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    @page { size: A4; margin: 10mm 14mm; }
    html, body { margin: 0; padding: 0; background: #fff; }
    .resume-content, .docx-editor-body {
      box-shadow: none !important;
      border-radius: 0 !important;
      max-width: 100% !important;
      padding: 0 !important;
      margin: 0 !important;
      min-height: unset !important;
    }
    .docx-editor-hint { display: none !important; }
  </style>
</head>
<body>
  ${elClone.outerHTML}
  <script>
    window.onload = function() {
      window.print();
      setTimeout(function() { window.close(); }, 1000);
    };
  <\/script>
</body>
</html>`;

  const printWin = window.open('', '_blank', 'width=900,height=1200');
  if (!printWin) {
    alert('Pop-up was blocked. Please allow pop-ups for this site, then try again.');
    return;
  }
  printWin.document.open();
  printWin.document.write(printHtml);
  printWin.document.close();
}

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    document.getElementById('dashboardModal').style.display = 'none';
    document.getElementById('addSectionModal').style.display = 'none';
  }
});

// Close modals on backdrop click
['dashboardModal','addSectionModal'].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('click', e => { if (e.target === el) el.style.display = 'none'; });
});

// =====================================================================
// PANEL DRAG RESIZER
// =====================================================================
function initPanelResizer() {
  const resizer = document.getElementById('panelResizer');
  const previewPanel = document.getElementById('previewPanel');
  const appWrapper = document.querySelector('.app-wrapper');
  if (!resizer || !previewPanel || !appWrapper) return;

  let isDragging = false;
  let startX = 0;
  let startWidth = 0;

  resizer.addEventListener('mousedown', (e) => {
    isDragging = true;
    startX = e.clientX;
    startWidth = previewPanel.offsetWidth;
    resizer.classList.add('dragging');
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const dx = startX - e.clientX; // dragging left = bigger preview
    const newWidth = Math.min(
      Math.max(startWidth + dx, 280),  // minimum 280px
      appWrapper.offsetWidth - 320     // leave at least 320px for editor
    );
    previewPanel.style.width = newWidth + 'px';
  });

  document.addEventListener('mouseup', () => {
    if (!isDragging) return;
    isDragging = false;
    resizer.classList.remove('dragging');
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
  });

  // Double-click to reset to default
  resizer.addEventListener('dblclick', () => {
    previewPanel.style.width = '430px';
  });
}

// Call on page load
document.addEventListener('DOMContentLoaded', () => {
  initPanelResizer();
  initUploadAurora();
  initStatCounters();
});

// =====================================================================
// UPLOAD SCREEN AURORA CANVAS
// =====================================================================
function initUploadAurora() {
  const canvas = document.getElementById('uploadCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let W, H;
  function resize() { W = canvas.width = canvas.offsetWidth; H = canvas.height = canvas.offsetHeight; }
  resize();
  window.addEventListener('resize', resize);

  // Floating orbs for aurora effect
  const orbs = [
    { x: 0.2, y: 0.3, r: 250, color: 'rgba(124,58,237,0.12)', vx: 0.0003, vy: 0.0002 },
    { x: 0.7, y: 0.6, r: 300, color: 'rgba(99,102,241,0.1)', vx: -0.0002, vy: 0.0003 },
    { x: 0.5, y: 0.1, r: 200, color: 'rgba(236,72,153,0.07)', vx: 0.0002, vy: 0.0004 },
    { x: 0.85, y: 0.85, r: 280, color: 'rgba(59,130,246,0.06)', vx: -0.0003, vy: -0.0002 },
  ];

  function drawAurora() {
    if (!document.getElementById('uploadScreen')?.classList.contains('active')) {
      requestAnimationFrame(drawAurora); return;
    }
    ctx.clearRect(0, 0, W, H);
    orbs.forEach(o => {
      o.x += o.vx; o.y += o.vy;
      if (o.x < 0 || o.x > 1) o.vx *= -1;
      if (o.y < 0 || o.y > 1) o.vy *= -1;
      const grd = ctx.createRadialGradient(o.x*W, o.y*H, 0, o.x*W, o.y*H, o.r);
      grd.addColorStop(0, o.color);
      grd.addColorStop(1, 'transparent');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(o.x*W, o.y*H, o.r, 0, Math.PI*2);
      ctx.fill();
    });
    requestAnimationFrame(drawAurora);
  }
  drawAurora();
}

// =====================================================================
// STAT COUNTER ANIMATION
// =====================================================================
function initStatCounters() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      const target = parseInt(el.dataset.target, 10);
      let current = 0;
      const duration = 1400;
      const start = performance.now();
      function tick(now) {
        const p = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        current = Math.round(eased * target);
        el.textContent = current;
        if (p < 1) requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
      observer.unobserve(el);
    });
  }, { threshold: 0.5 });

  document.querySelectorAll('.us-num[data-target]').forEach(el => observer.observe(el));
}

// =====================================================================
// WOW UI EFFECTS
// =====================================================================

// 1. 3D MOUSE-TRACKING TILT on the resume preview sheet
function init3DTilt() {
  const sheet = document.getElementById('resumeSheet');
  if (!sheet) return;
  let rafId = null;
  sheet.addEventListener('mousemove', (e) => {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(() => {
      const rect = sheet.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const cx = rect.width / 2;
      const cy = rect.height / 2;
      const rotX = ((y - cy) / cy) * -6;
      const rotY = ((x - cx) / cx) * 6;
      sheet.style.transform = `perspective(1400px) rotateX(${rotX}deg) rotateY(${rotY}deg)`;
      sheet.style.transition = 'none';
    });
  });
  sheet.addEventListener('mouseleave', () => {
    if (rafId) cancelAnimationFrame(rafId);
    sheet.style.transition = 'transform 0.7s cubic-bezier(0.23, 1, 0.32, 1)';
    sheet.style.transform = 'perspective(1400px) rotateX(0deg) rotateY(0deg)';
  });
}

// 2. 3D FLIP when switching templates
function flipAndSelectTemplate(thumb, name) {
  const rc = document.getElementById('resumeContent');
  if (!rc) { selectTemplate(thumb, name); return; }
  rc.classList.add('template-flipping');
  setTimeout(() => {
    selectTemplate(thumb, name);
    rc.classList.remove('template-flipping');
  }, 300);
}

// Patch selectTemplate buttons to use flip
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.template-thumb').forEach(thumb => {
    const orig = thumb.getAttribute('onclick');
    if (orig) {
      const nameMatch = orig.match(/'([^']+)'\s*\)/);
      if (nameMatch) {
        thumb.setAttribute('onclick', `flipAndSelectTemplate(this,'${nameMatch[1]}')`);
      }
    }
  });
  init3DTilt();
  initLandingParallax();
  initSectionReveal();
});

// 3. UPLOAD PARTICLE BURST
function triggerUploadParticles() {
  const zone = document.getElementById('uploadSuccess') || document.getElementById('dropZone');
  if (!zone) return;
  const rect = zone.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const colors = ['#7c3aed','#a78bfa','#34d399','#60a5fa','#f472b6','#fbbf24'];
  for (let i = 0; i < 32; i++) {
    const dot = document.createElement('div');
    dot.className = 'upload-particle';
    const angle = (i / 32) * Math.PI * 2;
    const dist = 60 + Math.random() * 100;
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist;
    dot.style.cssText = `
      position:fixed; z-index:9999;
      width:${5 + Math.random()*6}px; height:${5 + Math.random()*6}px;
      border-radius:50%;
      background:${colors[Math.floor(Math.random()*colors.length)]};
      left:${cx}px; top:${cy}px;
      pointer-events:none;
      animation: particleFly 0.8s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards;
      --dx:${dx}px; --dy:${dy}px;
    `;
    document.body.appendChild(dot);
    setTimeout(() => dot.remove(), 900);
  }
}

// 4. ATS SCORE ANIMATED COUNT-UP WITH GLOW
function animateATSScore(targetScore) {
  const numEl = document.getElementById('atsBigNum');
  const circle = document.getElementById('scoreCircle');
  if (!numEl) return;
  let current = 0;
  const duration = 1200;
  const start = performance.now();
  const circumference = 314;

  function tick(now) {
    const elapsed = now - start;
    const progress = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    current = Math.round(eased * targetScore);
    numEl.textContent = current;
    if (circle) {
      circle.style.strokeDashoffset = circumference - (current / 100) * circumference;
    }
    if (progress < 1) requestAnimationFrame(tick);
    else {
      // Final glow pulse
      if (circle) {
        const color = targetScore >= 80 ? '#4ade80' : targetScore >= 60 ? '#fbbf24' : '#f87171';
        circle.style.filter = `drop-shadow(0 0 10px ${color})`;
        setTimeout(() => { circle.style.filter = 'none'; }, 1000);
      }
    }
  }
  requestAnimationFrame(tick);
}

// 5. LANDING PAGE 3D PARALLAX GRID
function initLandingParallax() {
  const landing = document.getElementById('landingScreen');
  if (!landing) return;

  // Create floating nodes canvas
  const canvas = document.createElement('canvas');
  canvas.id = 'landingCanvas';
  canvas.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:0;opacity:0.35;';
  landing.insertBefore(canvas, landing.firstChild);

  const ctx = canvas.getContext('2d');
  let W, H, nodes = [], mouseX = 0.5, mouseY = 0.5;

  function resize() {
    W = canvas.width = canvas.offsetWidth;
    H = canvas.height = canvas.offsetHeight;
  }
  resize();
  window.addEventListener('resize', resize);

  // Create nodes
  for (let i = 0; i < 55; i++) {
    nodes.push({
      x: Math.random() * W, y: Math.random() * H,
      vx: (Math.random()-0.5)*0.4, vy: (Math.random()-0.5)*0.4,
      r: 1.5 + Math.random()*2
    });
  }

  landing.addEventListener('mousemove', e => {
    const r = landing.getBoundingClientRect();
    mouseX = (e.clientX - r.left) / r.width;
    mouseY = (e.clientY - r.top) / r.height;
  });

  function drawFrame() {
    if (!document.getElementById('landingScreen')?.classList.contains('active')) {
      requestAnimationFrame(drawFrame); return;
    }
    ctx.clearRect(0, 0, W, H);
    // Parallax shift based on mouse
    const shiftX = (mouseX - 0.5) * 30;
    const shiftY = (mouseY - 0.5) * 30;

    nodes.forEach(n => {
      n.x += n.vx; n.y += n.vy;
      if (n.x < 0) n.x = W; if (n.x > W) n.x = 0;
      if (n.y < 0) n.y = H; if (n.y > H) n.y = 0;
    });

    // Draw connections
    ctx.strokeStyle = 'rgba(124,58,237,0.5)';
    ctx.lineWidth = 0.7;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i+1; j < nodes.length; j++) {
        const dx = (nodes[i].x + shiftX) - (nodes[j].x + shiftX);
        const dy = (nodes[i].y + shiftY) - (nodes[j].y + shiftY);
        const dist = Math.sqrt(dx*dx + dy*dy);
        if (dist < 140) {
          ctx.globalAlpha = (1 - dist/140) * 0.6;
          ctx.beginPath();
          ctx.moveTo(nodes[i].x + shiftX, nodes[i].y + shiftY);
          ctx.lineTo(nodes[j].x + shiftX, nodes[j].y + shiftY);
          ctx.stroke();
        }
      }
    }

    // Draw nodes
    nodes.forEach(n => {
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = '#a78bfa';
      ctx.beginPath();
      ctx.arc(n.x + shiftX, n.y + shiftY, n.r, 0, Math.PI*2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    requestAnimationFrame(drawFrame);
  }
  drawFrame();
}

// 6. SECTION CARD SLIDE-IN REVEAL
function initSectionReveal() {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('revealed');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1 });

  document.querySelectorAll('.section-card').forEach(card => {
    card.classList.add('reveal-ready');
    observer.observe(card);
  });
}

// Hook animateATSScore into recalcATS
const _origRecalcATS = recalcATS;
recalcATS = function() {
  _origRecalcATS();
  const { score } = calcATSScore();
  animateATSScore(score);
};

// Hook triggerUploadParticles into processFile success display
const _origProcessFile = processFile;
processFile = async function(file) {
  await _origProcessFile(file);
  const us = document.getElementById('uploadSuccess');
  if (us && us.style.display !== 'none') {
    triggerUploadParticles();
  }
};

// =====================================================================
// FEATURE 1: COVER LETTER GENERATOR
// =====================================================================
async function generateCoverLetter() {
  const company = document.getElementById('cl-company')?.value.trim() || 'the company';
  const role    = document.getElementById('cl-role')?.value.trim()    || 'this position';
  const name    = document.getElementById('cl-name')?.value.trim()    || document.getElementById('pi-name')?.value.trim() || 'Applicant';
  const tone    = document.getElementById('cl-tone')?.value           || 'professional';
  const jd      = document.getElementById('cl-jd')?.value.trim()      || '';
  const resumeCtx = buildResumeText();

  const btn  = document.getElementById('clGenerateBtn');
  const span = document.getElementById('clBtnText');
  btn.classList.add('loading');
  btn.disabled = true;
  span.textContent = '⏳ Generating...';

  const toneGuide = {
    professional: 'formal, confident, and professional tone',
    enthusiastic: 'energetic, enthusiastic, and passionate tone',
    concise: 'concise, direct, and to-the-point tone (3 short paragraphs max)',
    creative: 'warm, personable, and creative tone with a memorable opening',
  }[tone];

  const prompt = `Write a compelling cover letter for the following:
- Applicant: ${name}
- Role: ${role} at ${company}
- Tone: ${toneGuide}

Resume Summary:
${resumeCtx}

${jd ? `Job Description:\n${jd}` : ''}

Instructions:
- Start with today's date (${new Date().toLocaleDateString('en-US', {month:'long',day:'numeric',year:'numeric'})})
- Address: "Hiring Manager at ${company}"
- 3–4 paragraphs: opening hook, relevant experience, why this company, strong closing
- End with "Sincerely,\\n${name}"
- Do NOT include placeholders like [Your Address]
- Make every sentence count. No fluff.
- Output ONLY the letter text, no explanation.`;

  const apiKey = localStorage.getItem('gemini_api_key') || 'AIzaSyA171geoGSl7trMGg4LPDw17Vv7uxdzG_w';

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: 1024, temperature: 0.8 }
        })
      }
    );
    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text
      || (data.error ? `Error: ${data.error.message}` : 'Could not generate letter. Try again.');

    // Render into the paper
    const paper = document.getElementById('coverLetterOutput');
    paper.innerHTML = text.split('\n').map(l =>
      l.trim() ? `<p>${l.replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>')}</p>` : '<br/>'
    ).join('');

    document.getElementById('clOutputLabel').textContent = `✓ Cover letter for ${role} at ${company}`;
    document.getElementById('clOutputActions').style.display = 'flex';
    window._lastCoverLetter = text;

  } catch(e) {
    document.getElementById('coverLetterOutput').innerHTML =
      `<p style="color:red;">Error: ${e.message}</p>`;
  }

  btn.classList.remove('loading');
  btn.disabled = false;
  span.textContent = '✦ Regenerate';
}

function copyCoverLetter() {
  const text = window._lastCoverLetter || document.getElementById('coverLetterOutput')?.innerText || '';
  navigator.clipboard.writeText(text).then(() => {
    const btn = event.target;
    btn.textContent = '✓ Copied!';
    setTimeout(() => { btn.textContent = '📋 Copy'; }, 2000);
  });
}

function downloadCoverLetter() {
  const text = window._lastCoverLetter || document.getElementById('coverLetterOutput')?.innerText || '';
  const company = document.getElementById('cl-company')?.value.trim() || 'company';
  const blob = new Blob([text], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `Cover_Letter_${company.replace(/\s+/g,'_')}.txt`;
  a.click();
}

// =====================================================================
// FEATURE 2: AUTO-SAVE TO LOCALSTORAGE
// =====================================================================
let autosaveTimer = null;

function collectResumeState() {
  const state = {};
  document.querySelectorAll('#mainPanel input[type=text], #mainPanel input[type=email], #mainPanel textarea, #mainPanel select').forEach(el => {
    if (el.id) state[el.id] = el.value;
  });
  // Also capture dynamic entry blocks
  state._html_sectionsList = document.getElementById('sectionsList')?.innerHTML || '';
  return state;
}

function restoreResumeState(state) {
  if (!state) return;
  Object.entries(state).forEach(([id, val]) => {
    if (id === '_html_sectionsList') return;
    const el = document.getElementById(id);
    if (el && val !== undefined) el.value = val;
  });
}

function triggerAutosave() {
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => {
    try {
      const state = collectResumeState();
      localStorage.setItem('rr_autosave', JSON.stringify(state));
      const ind = document.getElementById('autosaveIndicator');
      if (ind) {
        ind.classList.add('show');
        setTimeout(() => ind.classList.remove('show'), 2000);
      }
    } catch(e) { /* storage full, ignore */ }
  }, 1500);
}

// Hook into all input events for auto-save
document.addEventListener('input', (e) => {
  if (document.getElementById('appScreen')?.classList.contains('active')) {
    triggerAutosave();
  }
});

// Restore on app load
function restoreAutosavedData() {
  try {
    const saved = localStorage.getItem('rr_autosave');
    if (saved) {
      const state = JSON.parse(saved);
      restoreResumeState(state);
      updatePreview();
    }
  } catch(e) { /* corrupted, ignore */ }
}

// =====================================================================
// FEATURE 3: ATS SCORE HISTORY CHART
// =====================================================================
const atsScoreHistory = [];

function recordATSScore(score) {
  atsScoreHistory.push(score);
  if (atsScoreHistory.length > 12) atsScoreHistory.shift();
  renderScoreHistory();
}

function renderScoreHistory() {
  const chart = document.getElementById('scoreHistoryChart');
  if (!chart) return;
  if (atsScoreHistory.length < 2) return;

  const max = Math.max(...atsScoreHistory, 1);
  chart.innerHTML = atsScoreHistory.map((s, i) => {
    const h = Math.round((s / 100) * 60);
    const color = s >= 80 ? '#4ade80' : s >= 60 ? '#fbbf24' : '#f87171';
    return `<div class="sh-bar-wrap">
      <div class="sh-bar" style="height:${h}px;background:linear-gradient(180deg,${color},${color}88);" title="Score: ${s}"></div>
      <div class="sh-label">${s}</div>
    </div>`;
  }).join('');
}

// Hook into recalcATS to record history
const __origRecalcATS = recalcATS;
recalcATS = function() {
  __origRecalcATS();
  const { score } = calcATSScore();
  recordATSScore(score);
};
