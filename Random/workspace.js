/* =========================================================================
   گام ۴: منطق کامل فضای کاری، کانبان پیشرفته، AI Agent، Analytics و RBAC (workspace.js)
   ========================================================================= */

let draggedTaskMeta = null;
let activeModalTaskRef = null;
let lastAiSuggestion = null;

let activeSearchFilters = {
  query: '',
  member: '',
  section: '',
  due: '',
  color: '',
  hasFile: false,
  hasComment: false,
  approvedOnly: false
};

const SECTION_META = [
  { key: 'todo', label: 'برای انجام', dotClass: 'dot-todo' },
  { key: 'doing', label: 'در حال انجام', dotClass: 'dot-doing' },
  { key: 'done', label: 'انجام شده', dotClass: 'dot-done' }
];

// ================= ۱. مدیریت تب‌ها (Sheets) و بورد کانبان پیشرفته =================
function renderTabs() {
  const bar = document.getElementById('sheetsTabBar');
  if (!bar) return;
  let html = state.sheets.map(s => `
    <div class="sheet-tab ${s.id === state.activeSheetId ? 'active' : ''}"
         onclick="selectSheet('${s.id}')"
         oncontextmenu="openSheetContextMenu(event, '${s.id}')">
      <span>${escapeHtml(s.title)}</span>
      ${state.sheets.length > 1 ? `<span class="corner-close-btn" title="حذف صفحه" onclick="deleteSheetById(event, '${s.id}')">×</span>` : ''}
    </div>
  `).join('');

  html += `
    <button class="tab-action-btn" title="ایجاد صفحه جدید" onclick="toggleNewSheetPopover(event)">
      <i class="fa-solid fa-plus"></i>
    </button>
    <button class="tab-action-btn" title="تنظیمات پروژه" onclick="openSettingsTab('project')">
      <i class="fa-solid fa-gear"></i>
    </button>
  `;
  bar.innerHTML = html;
}

function selectSheet(sheetId) {
  state.activeSheetId = sheetId;
  saveState();
  switchMainMenu('tasks');
  renderTabs();
  renderBoard();
}

function deleteSheetById(e, sheetId) {
  if (e) e.stopPropagation();
  if (state.sheets.length <= 1) return;
  state.sheets = state.sheets.filter(s => s.id !== sheetId);
  if (state.activeSheetId === sheetId) state.activeSheetId = state.sheets[0].id;
  saveState();
  renderTabs();
  renderBoard();
}

function renameSheetById(sheetId) {
  const sheet = state.sheets.find(s => s.id === sheetId);
  if (!sheet) return;
  const newName = prompt('نام جدید صفحه را وارد کنید:', sheet.title);
  if (newName && newName.trim()) {
    sheet.title = newName.trim();
    saveState();
    renderTabs();
  }
}

function toggleNewSheetPopover(e) {
  e.stopPropagation();
  const pop = document.getElementById('newSheetPopover');
  pop.classList.toggle('show');
  const input = document.getElementById('newSheetInput');
  input.value = '';
  input.focus();
}

function closeAllPopovers() {
  const pop = document.getElementById('newSheetPopover');
  if (pop) pop.classList.remove('show');
}

function confirmAddSheet() {
  const input = document.getElementById('newSheetInput');
  const title = input.value.trim();
  if (!title) return input.focus();

  const newSheet = { id: 'sheet-' + Date.now(), title, lists: [] };
  state.sheets.push(newSheet);
  state.activeSheetId = newSheet.id;
  saveState();
  closeAllPopovers();
  renderTabs();
  renderBoard();
}

function renderBoard() {
  const sheet = getActiveSheet();
  const board = document.getElementById('kanbanBoardView');
  if (!board || !sheet) return;

  let html = sheet.lists.map(list => {
    const sectionsHtml = SECTION_META.map(sec => {
      if (activeSearchFilters.section && activeSearchFilters.section !== sec.key) return '';

      const rawTasks = list.sections[sec.key] || [];
      const filteredTasks = rawTasks.filter(taskMatchesFilters);

      const cardsHtml = filteredTasks.map(task => `
        <div class="task-card"
             draggable="true"
             ondragstart="onDragStart(event, '${list.id}', '${sec.key}', '${task.id}')"
             ondragend="onDragEnd(event)"
             oncontextmenu="openTaskContextMenu(event, '${list.id}', '${sec.key}', '${task.id}')"
             onclick="openTaskModal('${list.id}', '${sec.key}', '${task.id}')">
          ${task.labelColor ? `<div class="task-label-strip" style="background:${task.labelColor}"></div>` : ''}
          <div class="task-card-top-row">
            <div class="task-card-title">${escapeHtml(task.title)}</div>
            <button class="corner-close-btn task-card-del-btn" title="حذف سریع تسک" onclick="deleteTaskDirect(event, '${list.id}', '${sec.key}', '${task.id}')">×</button>
          </div>
          <div class="task-card-meta-tags">
            ${task.complexity ? `<span class="badge-pill gold" style="font-size:10.5px;">پیچیدگی: ${escapeHtml(task.complexity)}</span>` : ''}
            ${task.dependencyTitle ? `<span class="badge-pill danger" style="font-size:10.5px;" title="پیش‌نیاز"><i class="fa-solid fa-link"></i> ${escapeHtml(task.dependencyTitle)}</span>` : ''}
            ${task.adminApproved ? `<span class="badge-pill" style="font-size:10.5px;"><i class="fa-solid fa-circle-check"></i> تایید مدیر</span>` : ''}
          </div>
          <div class="task-card-footer">
            <div class="task-badges">
              ${task.description ? `<span title="دارای توضیحات"><i class="fa-solid fa-align-right"></i></span>` : ''}
              ${(task.comments && task.comments.length) ? `<span><i class="fa-regular fa-comment"></i> ${toFaNum(task.comments.length)}</span>` : ''}
              ${(task.files && task.files.length) ? `<span><i class="fa-solid fa-paperclip"></i> ${toFaNum(task.files.length)}</span>` : ''}
              ${task.dueDate ? `<span class="task-due-badge"><i class="fa-regular fa-calendar"></i> ${escapeHtml(task.dueDate)}</span>` : ''}
            </div>
            <div class="avatar-xs" title="مسئول: ${escapeHtml(task.creator || state.user.name)}">${(task.creator || state.user.name)[0]}</div>
          </div>
        </div>
      `).join('');

      return `
        <div class="status-section">
          <div class="status-header">
            <div class="status-title-wrap">
              <span class="status-dot ${sec.dotClass}"></span>
              <span>${sec.label} (${toFaNum(filteredTasks.length)})</span>
            </div>
            <button class="add-task-trigger" title="افزودن تسک جدید" onclick="openInlineTaskForm('${list.id}', '${sec.key}')">
              <i class="fa-solid fa-plus"></i>
            </button>
          </div>

          <div class="inline-task-form" id="form-${list.id}-${sec.key}">
            <input type="text" id="input-${list.id}-${sec.key}" class="input-field" style="margin-bottom:8px;"
                   placeholder="عنوان تسک جدید..."
                   onkeydown="if(event.key==='Enter') submitInlineTask('${list.id}', '${sec.key}')">
            <div style="display:flex; justify-content:flex-end; gap:6px;">
              <button class="btn-outline" style="padding:4px 10px;" onclick="closeInlineTaskForm('${list.id}', '${sec.key}')">انصراف</button>
              <button class="btn-green" style="padding:4px 12px;" onclick="submitInlineTask('${list.id}', '${sec.key}')">ثبت</button>
            </div>
          </div>

          <div class="tasks-dropzone"
               ondragover="event.preventDefault(); this.classList.add('drag-over')"
               ondragleave="this.classList.remove('drag-over')"
               ondrop="onDropTask(event, '${list.id}', '${sec.key}')">
            ${cardsHtml}
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="list-column" oncontextmenu="openListContextMenu(event, '${list.id}')">
        <div class="list-header">
          <span class="list-title">${escapeHtml(list.title)}</span>
          <button class="corner-close-btn" title="حذف لیست" onclick="deleteListColumn('${list.id}')">×</button>
        </div>
        <div class="list-body">${sectionsHtml}</div>
      </div>
    `;
  }).join('');

  html += `
    <div class="new-list-column">
      <div class="new-list-trigger" id="newListTriggerBtn" onclick="openNewListForm()">
        <i class="fa-solid fa-plus"></i>
        <span>ایجاد لیست جدید</span>
      </div>
      <div class="new-list-form" id="newListFormBox">
        <input type="text" id="newListTitleInput" class="input-field" style="margin-bottom:10px;"
               placeholder="عنوان لیست جدید را وارد کنید..."
               onkeydown="if(event.key==='Enter') submitNewList()">
        <div style="display:flex; justify-content:flex-end; gap:8px;">
          <button class="btn-outline" onclick="closeNewListForm()">انصراف</button>
          <button class="btn-green" onclick="submitNewList()">ساخت لیست</button>
        </div>
      </div>
    </div>
  `;

  board.innerHTML = html;
}

function openNewListForm() {
  document.getElementById('newListTriggerBtn').style.display = 'none';
  document.getElementById('newListFormBox').classList.add('active');
  const input = document.getElementById('newListTitleInput');
  input.value = '';
  input.focus();
}

function closeNewListForm() {
  document.getElementById('newListTriggerBtn').style.display = 'flex';
  document.getElementById('newListFormBox').classList.remove('active');
}

function submitNewList() {
  const input = document.getElementById('newListTitleInput');
  const title = input.value.trim();
  if (!title) return input.focus();

  const sheet = getActiveSheet();
  sheet.lists.push({
    id: 'list-' + Date.now(),
    title,
    sections: { todo: [], doing: [], done: [] }
  });
  saveState();
  renderBoard();
}

function deleteListColumn(listId) {
  const sheet = getActiveSheet();
  sheet.lists = sheet.lists.filter(l => l.id !== listId);
  saveState();
  renderBoard();
}

function renameListColumn(listId) {
  const sheet = getActiveSheet();
  const list = sheet.lists.find(l => l.id === listId);
  if (!list) return;
  const newTitle = prompt('عنوان جدید لیست:', list.title);
  if (newTitle && newTitle.trim()) {
    list.title = newTitle.trim();
    saveState();
    renderBoard();
  }
}

function openInlineTaskForm(listId, secKey) {
  document.querySelectorAll('.inline-task-form').forEach(f => f.classList.remove('active'));
  const form = document.getElementById(`form-${listId}-${secKey}`);
  const input = document.getElementById(`input-${listId}-${secKey}`);
  if (form && input) {
    form.classList.add('active');
    input.value = '';
    input.focus();
  }
}

function closeInlineTaskForm(listId, secKey) {
  const form = document.getElementById(`form-${listId}-${secKey}`);
  if (form) form.classList.remove('active');
}

function submitInlineTask(listId, secKey) {
  const input = document.getElementById(`input-${listId}-${secKey}`);
  const title = input.value.trim();
  if (!title) return input.focus();

  const sheet = getActiveSheet();
  const list = sheet.lists.find(l => l.id === listId);
  if (!list) return;

  list.sections[secKey].push({
    id: 'task-' + Date.now(),
    title,
    description: '',
    creator: state.user.name,
    createdAt: '۲۴ آبان ۱۴۰۵',
    labelColor: '',
    dueDate: '',
    complexity: 'متوسط',
    dependencyTitle: '',
    adminApproved: false,
    timeLogged: '۰۰:۰۰:۰۰',
    files: [],
    checklist: [],
    comments: []
  });

  addTimelineLog(state.user.name, `ایجاد تسک جدید «${title}» در لیست ${list.title}`);
  saveState();
  renderBoard();
}

function deleteTaskDirect(e, listId, secKey, taskId) {
  if (e) e.stopPropagation();
  const sheet = getActiveSheet();
  const list = sheet.lists.find(l => l.id === listId);
  if (!list) return;
  list.sections[secKey] = list.sections[secKey].filter(t => t.id !== taskId);
  saveState();
  renderBoard();
}

function moveTaskSectionDirect(listId, fromSecKey, toSecKey, taskId) {
  if (fromSecKey === toSecKey) return;
  const sheet = getActiveSheet();
  const list = sheet.lists.find(l => l.id === listId);
  if (!list) return;
  const idx = list.sections[fromSecKey].findIndex(t => t.id === taskId);
  if (idx === -1) return;
  const [task] = list.sections[fromSecKey].splice(idx, 1);
  list.sections[toSecKey].push(task);
  saveState();
  renderBoard();
}

function onDragStart(e, listId, secKey, taskId) {
  draggedTaskMeta = { listId, secKey, taskId };
  e.currentTarget.style.opacity = '0.45';
}

function onDragEnd(e) {
  e.currentTarget.style.opacity = '1';
  document.querySelectorAll('.tasks-dropzone').forEach(z => z.classList.remove('drag-over'));
}

function onDropTask(e, targetListId, targetSecKey) {
  e.preventDefault();
  e.currentTarget.classList.remove('drag-over');
  if (!draggedTaskMeta) return;

  const sheet = getActiveSheet();
  const srcList = sheet.lists.find(l => l.id === draggedTaskMeta.listId);
  const tgtList = sheet.lists.find(l => l.id === targetListId);
  if (!srcList || !tgtList) return;

  const arr = srcList.sections[draggedTaskMeta.secKey];
  const idx = arr.findIndex(t => t.id === draggedTaskMeta.taskId);
  if (idx === -1) return;

  const [moved] = arr.splice(idx, 1);
  tgtList.sections[targetSecKey].push(moved);
  draggedTaskMeta = null;
  saveState();
  renderBoard();
}

// ================= ۲. جستجوی پیشرفته و تقویم شمسی =================
function initSearchJalaliSelects() {
  const searchMonthSel = document.getElementById('searchCalMonth');
  const modalMonthSel = document.getElementById('modalCalMonth');
  if (!searchMonthSel || !modalMonthSel) return;
  const optionsHtml = JALALI_MONTHS.map((m, idx) => `<option value="${idx}" ${idx === 7 ? 'selected' : ''}>${m.name}</option>`).join('');
  searchMonthSel.innerHTML = optionsHtml;
  modalMonthSel.innerHTML = optionsHtml;
  renderSearchJalaliGrid();
}

function toggleSearchCalendar(forceShow) {
  const pop = document.getElementById('searchJalaliPopover');
  if (typeof forceShow === 'boolean') pop.classList.toggle('show', forceShow);
  else pop.classList.toggle('show');
  renderSearchJalaliGrid();
}

function renderSearchJalaliGrid() {
  const mIdx = Number(document.getElementById('searchCalMonth')?.value) || 7;
  const year = document.getElementById('searchCalYear')?.value || '۱۴۰۵';
  const monthObj = JALALI_MONTHS[mIdx];
  const grid = document.getElementById('searchJalaliGrid');
  if (!grid) return;
  const currentVal = (document.getElementById('filterDue')?.value || '').trim();

  let html = '';
  for (let d = 1; d <= monthObj.days; d++) {
    const dFa = toFaNum(d);
    const shortDateStr = `${dFa} ${monthObj.name}`;
    const isSel = currentVal.includes(shortDateStr);
    html += `<div class="jalali-day ${isSel ? 'selected-day' : ''}" onclick="selectSearchJalaliDate('${shortDateStr}')">${dFa}</div>`;
  }
  grid.innerHTML = html;
}

function selectSearchJalaliDate(dateStr) {
  document.getElementById('filterDue').value = dateStr;
  document.getElementById('searchJalaliPopover').classList.remove('show');
  renderSearchJalaliGrid();
}

function clearSearchDueDate() {
  document.getElementById('filterDue').value = '';
  document.getElementById('searchJalaliPopover').classList.remove('show');
  renderSearchJalaliGrid();
}

function openSearchPanel() {
  document.getElementById('advancedSearchPanel').classList.add('show');
}

function handleLiveSearch(val) {
  activeSearchFilters.query = val.trim().toLowerCase();
  renderBoard();
}

function applyAdvancedFilters() {
  activeSearchFilters.member = document.getElementById('filterMember').value;
  activeSearchFilters.section = document.getElementById('filterSection').value;
  activeSearchFilters.due = document.getElementById('filterDue').value.trim();
  activeSearchFilters.color = document.getElementById('filterColor').value;
  activeSearchFilters.hasFile = document.getElementById('chkHasFile').checked;
  activeSearchFilters.hasComment = document.getElementById('chkHasComment').checked;
  activeSearchFilters.approvedOnly = document.getElementById('chkApprovedOnly')?.checked || false;

  document.getElementById('advancedSearchPanel').classList.remove('show');
  document.getElementById('searchJalaliPopover').classList.remove('show');
  renderBoard();
}

function taskMatchesFilters(task) {
  if (activeSearchFilters.query) {
    const matchTitle = task.title.toLowerCase().includes(activeSearchFilters.query);
    const matchDesc = (task.description || '').toLowerCase().includes(activeSearchFilters.query);
    if (!matchTitle && !matchDesc) return false;
  }
  if (activeSearchFilters.member && task.creator !== activeSearchFilters.member) return false;
  if (activeSearchFilters.due && !(task.dueDate || '').includes(activeSearchFilters.due)) return false;
  if (activeSearchFilters.color && task.labelColor !== activeSearchFilters.color) return false;
  if (activeSearchFilters.hasFile && (!task.files || !task.files.length)) return false;
  if (activeSearchFilters.hasComment && (!task.comments || !task.comments.length)) return false;
  if (activeSearchFilters.approvedOnly && !task.adminApproved) return false;
  return true;
}

function exportFilteredTasks() {
  const all = getAllTasksInActiveSheet();
  const csv = 'Title,Assignee,Complexity,Approved,DueDate,TimeLogged\n' +
    all.map(t => `"${t.title}","${t.creator}","${t.complexity || 'متوسط'}","${t.adminApproved ? 'Yes' : 'No'}","${t.dueDate}","${t.timeLogged}"`).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'odysseus-tasks.csv';
  a.click();
}

// ================= ۳. مودال جزئیات تسک پیشرفته (وابستگی، پیچیدگی، تایید مدیر) =================
function openTaskModal(listId, secKey, taskId) {
  const sheet = getActiveSheet();
  const list = sheet.lists.find(l => l.id === listId);
  if (!list) return;
  const task = list.sections[secKey].find(t => t.id === taskId);
  if (!task) return;

  activeModalTaskRef = { task, list, secKey };
  populateTaskModal();
  document.getElementById('taskModalOverlay').classList.add('show');
}

function populateTaskModal() {
  if (!activeModalTaskRef) return;
  const { task, list, secKey } = activeModalTaskRef;

  document.getElementById('modalCreatorAvatar').textContent = (task.creator || 'A')[0];
  document.getElementById('modalTaskTitle').value = task.title;
  document.getElementById('modalTaskMeta').textContent = `مسئول: ${task.creator} | ایجاد: ${task.createdAt}`;

  // دکمه تایید مدیر (Manager Approval)
  const appBtn = document.getElementById('modalAdminApprovalBtn');
  if (task.adminApproved) {
    appBtn.className = 'btn-green';
    appBtn.innerHTML = '<i class="fa-solid fa-circle-check"></i> تایید شده توسط مدیر';
  } else {
    appBtn.className = 'btn-outline';
    appBtn.innerHTML = '<i class="fa-regular fa-circle-check"></i> تایید مدیر';
  }

  // پیچیدگی و وابستگی تسک
  document.getElementById('toolComplexityLabel').textContent = `پیچیدگی: ${task.complexity || 'متوسط'}`;
  document.getElementById('taskComplexitySelect').value = task.complexity || 'متوسط';

  document.getElementById('toolDependencyLabel').textContent = task.dependencyTitle
    ? `پیش‌نیاز: ${task.dependencyTitle}`
    : 'وابستگی تسک (ندارد)';

  const allOtherTasks = getAllTasksInActiveSheet().filter(t => t.id !== task.id);
  const depSel = document.getElementById('taskDependencySelect');
  depSel.innerHTML = `<option value="">بدون پیش‌نیاز</option>` +
    allOtherTasks.map(t => `<option value="${escapeHtml(t.title)}" ${t.title === task.dependencyTitle ? 'selected' : ''}>${escapeHtml(t.title)}</option>`).join('');

  const descDisp = document.getElementById('modalDescDisplay');
  document.getElementById('modalDescEditor').style.display = 'none';
  if (task.description) {
    descDisp.style.display = 'block';
    descDisp.textContent = task.description;
  } else {
    descDisp.style.display = 'none';
  }

  const secObj = SECTION_META.find(s => s.key === secKey);
  document.getElementById('toolCurrentStatus').textContent = secObj ? secObj.label : 'برای انجام';
  document.getElementById('toolCurrentList').textContent = `لیست: ${list.title}`;
  document.getElementById('toolDueDateLabel').textContent = task.dueDate ? `سررسید: ${task.dueDate}` : 'تعیین سررسید';
  document.getElementById('customDueDateInput').value = task.dueDate || '';
  document.getElementById('toolTotalTime').textContent = `کل زمان: ${toFaNum(task.timeLogged || '۰۰:۰۰:۰۰')}`;

  renderModalJalaliGrid();
  renderModalChecklist();
  renderModalFiles();
  renderModalComments();
}

function toggleTaskAdminApproval() {
  if (!activeModalTaskRef) return;
  activeModalTaskRef.task.adminApproved = !activeModalTaskRef.task.adminApproved;
  saveState();
  populateTaskModal();
  renderBoard();
}

function setTaskComplexity(val) {
  if (!activeModalTaskRef) return;
  activeModalTaskRef.task.complexity = val;
  saveState();
  populateTaskModal();
  renderBoard();
}

function setTaskDependency(val) {
  if (!activeModalTaskRef) return;
  activeModalTaskRef.task.dependencyTitle = val;
  saveState();
  populateTaskModal();
  renderBoard();
}

function renderModalJalaliGrid() {
  const mIdx = Number(document.getElementById('modalCalMonth')?.value) || 7;
  const monthObj = JALALI_MONTHS[mIdx];
  const grid = document.getElementById('dueDateGrid');
  if (!grid) return;
  let daysHtml = '';
  for (let i = 1; i <= monthObj.days; i++) {
    const dFa = toFaNum(i);
    daysHtml += `<div class="jalali-day" onclick="setTaskDueDate('${dFa} ${monthObj.name}')">${dFa}</div>`;
  }
  grid.innerHTML = daysHtml;
}

function closeTaskModal() {
  document.getElementById('taskModalOverlay').classList.remove('show');
  activeModalTaskRef = null;
  renderBoard();
}

function updateActiveTaskTitle(val) {
  if (!activeModalTaskRef || !val.trim()) return;
  activeModalTaskRef.task.title = val.trim();
  saveState();
  renderBoard();
}

function toggleDescEditor(show) {
  if (!activeModalTaskRef) return;
  const ed = document.getElementById('modalDescEditor');
  const isShow = typeof show === 'boolean' ? show : ed.style.display === 'none';
  ed.style.display = isShow ? 'flex' : 'none';
  if (isShow) document.getElementById('modalDescTextarea').value = activeModalTaskRef.task.description || '';
}

function saveTaskDescription() {
  if (!activeModalTaskRef) return;
  activeModalTaskRef.task.description = document.getElementById('modalDescTextarea').value.trim();
  saveState();
  populateTaskModal();
  renderBoard();
}

function setTaskColor(color) {
  if (!activeModalTaskRef) return;
  activeModalTaskRef.task.labelColor = color;
  saveState();
  renderBoard();
}

function setTaskDueDate(dateStr) {
  if (!activeModalTaskRef) return;
  activeModalTaskRef.task.dueDate = dateStr.trim();
  saveState();
  populateTaskModal();
  renderBoard();
}

function toggleToolSubPanel(id) {
  document.getElementById(id).classList.toggle('show');
}

function addChecklistItem() {
  if (!activeModalTaskRef) return;
  const inp = document.getElementById('newCheckItemInput');
  const text = inp.value.trim();
  if (!text) return;
  activeModalTaskRef.task.checklist.push({ text, done: false });
  inp.value = '';
  saveState();
  renderModalChecklist();
}

function removeChecklistItem(idx) {
  if (!activeModalTaskRef) return;
  activeModalTaskRef.task.checklist.splice(idx, 1);
  saveState();
  renderModalChecklist();
}

function renderModalChecklist() {
  const sec = document.getElementById('modalChecklistSection');
  const box = document.getElementById('modalChecklistItems');
  const items = (activeModalTaskRef && activeModalTaskRef.task.checklist) || [];
  if (!items.length) { sec.style.display = 'none'; return; }
  sec.style.display = 'block';
  box.innerHTML = items.map((it, idx) => `
    <div style="display:flex; align-items:center; justify-content:space-between; padding:4px 0;">
      <label style="display:flex; align-items:center; gap:8px; cursor:pointer; flex:1;">
        <input type="checkbox" ${it.done ? 'checked' : ''} onchange="activeModalTaskRef.task.checklist[${idx}].done=this.checked; saveState(); renderModalChecklist();">
        <span style="${it.done ? 'text-decoration:line-through; color:var(--text-muted);' : ''}">${escapeHtml(it.text)}</span>
      </label>
      <button class="corner-close-btn" onclick="removeChecklistItem(${idx})">×</button>
    </div>
  `).join('');
}

function handleTaskFileUpload(input) {
  if (!activeModalTaskRef || !input.files.length) return;
  const f = input.files[0];
  activeModalTaskRef.task.files.push({ name: f.name, size: Math.round(f.size / 1024) + ' KB' });
  saveState();
  renderModalFiles();
  renderBoard();
}

function removeTaskFile(idx) {
  if (!activeModalTaskRef) return;
  activeModalTaskRef.task.files.splice(idx, 1);
  saveState();
  renderModalFiles();
  renderBoard();
}

function renderModalFiles() {
  const box = document.getElementById('modalFilesList');
  const files = (activeModalTaskRef && activeModalTaskRef.task.files) || [];
  box.innerHTML = files.map((f, idx) => `
    <div style="display:flex; justify-content:space-between; align-items:center; background:var(--bg-body); padding:8px 12px; border-radius:var(--radius-md); font-size:12.5px;">
      <span><i class="fa-regular fa-file"></i> ${escapeHtml(f.name)}</span>
      <div style="display:flex; align-items:center; gap:8px;">
        <span style="color:var(--text-muted);">${f.size}</span>
        <button class="corner-close-btn" onclick="removeTaskFile(${idx})">×</button>
      </div>
    </div>
  `).join('');
}

function submitTaskComment() {
  if (!activeModalTaskRef) return;
  const inp = document.getElementById('modalCommentInput');
  const text = inp.value.trim();
  if (!text) return;
  activeModalTaskRef.task.comments.unshift({ author: state.user.name, text, date: 'اکنون' });
  inp.value = '';
  saveState();
  renderModalComments();
  renderBoard();
}

function removeTaskComment(idx) {
  if (!activeModalTaskRef) return;
  activeModalTaskRef.task.comments.splice(idx, 1);
  saveState();
  renderModalComments();
  renderBoard();
}

function renderModalComments() {
  const box = document.getElementById('modalCommentsList');
  const comments = (activeModalTaskRef && activeModalTaskRef.task.comments) || [];
  box.innerHTML = comments.map((c, idx) => `
    <div style="background:var(--bg-body); border:1px solid var(--border-color); border-radius:var(--radius-md); padding:10px 14px;">
      <div style="display:flex; justify-content:space-between; align-items:center; font-size:12px; color:var(--dark-green); font-weight:700; margin-bottom:4px;">
        <span>${escapeHtml(c.author)}</span>
        <div style="display:flex; align-items:center; gap:6px;">
          <span style="color:var(--text-muted); font-weight:400;">${escapeHtml(c.date)}</span>
          <button class="corner-close-btn" onclick="removeTaskComment(${idx})">×</button>
        </div>
      </div>
      <div>${escapeHtml(c.text)}</div>
    </div>
  `).join('');
}

function saveModalTimeLog() {
  if (!activeModalTaskRef) return;
  const val = document.getElementById('modalTimeLogInput').value.trim();
  if (!val) return;
  activeModalTaskRef.task.timeLogged = val;
  document.getElementById('modalTimeLogInput').value = '';
  saveState();
  populateTaskModal();
}

function cycleTaskStatus() {
  if (!activeModalTaskRef) return;
  const order = ['todo', 'doing', 'done'];
  const nextKey = order[(order.indexOf(activeModalTaskRef.secKey) + 1) % 3];
  const { list, task, secKey } = activeModalTaskRef;
  list.sections[secKey] = list.sections[secKey].filter(t => t.id !== task.id);
  list.sections[nextKey].push(task);
  activeModalTaskRef.secKey = nextKey;
  saveState();
  populateTaskModal();
  renderBoard();
}

function archiveCurrentTask() {
  if (!activeModalTaskRef) return;
  const { list, task, secKey } = activeModalTaskRef;
  list.sections[secKey] = list.sections[secKey].filter(t => t.id !== task.id);
  saveState();
  closeTaskModal();
}

function openAiChatFromModal() {
  closeTaskModal();
  toggleAiChatWidget(true);
  document.getElementById('aiWidgetInput').focus();
}

// ================= ۴. پنل اختصاصی هسته هوش مصنوعی (AI Agent Module) =================
function renderAiAgentView() {
  const box = document.getElementById('aiAgentRunsHistoryList');
  if (!box) return;

  box.innerHTML = (state.aiAgentRuns || []).map(run => `
    <div style="background:var(--bg-body); border:1px solid var(--border-color); border-right:4px solid var(--primary-green); border-radius:var(--radius-md); padding:14px;">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:6px;">
        <strong style="font-size:14.5px; color:var(--dark-green);">${escapeHtml(run.prompt)}</strong>
        <span class="badge-pill">اطمینان: ${toFaNum(run.confidence)}٪</span>
      </div>
      <div style="display:flex; gap:14px; flex-wrap:wrap; font-size:12.5px; color:var(--text-muted); margin-bottom:8px;">
        <span><i class="fa-solid fa-user-check" style="color:var(--primary-green);"></i> پیشنهاد مسئول: <b>${escapeHtml(run.suggestedAssignee)}</b></span>
        <span><i class="fa-solid fa-gauge-high" style="color:var(--gold-accent);"></i> پیچیدگی: <b>${escapeHtml(run.complexity)}</b></span>
        <span><i class="fa-regular fa-clock"></i> تخمین زمان: <b>${toFaNum(run.estimatedTime)}</b></span>
      </div>
      <div style="font-size:13px; margin-bottom:10px;"><b>استدلال AI:</b> ${escapeHtml(run.reasoning)}</div>
      <button class="btn-outline" style="padding:5px 12px; font-size:12px;" onclick="addAiSuggestedTaskToBoard('${run.id}')">
        <i class="fa-solid fa-plus"></i> افزودن مستقیم این تسک به بورد کانبان
      </button>
    </div>
  `).join('');
}

function runOdysseusAiAgent() {
  const inp = document.getElementById('aiPromptTaskInput');
  const promptText = inp.value.trim();
  if (!promptText) return inp.focus();

  const lower = promptText.toLowerCase();
  let bestMember = state.memberProfiles[0];
  let complexity = 'متوسط';
  let estTime = '03:30:00';
  let reason = 'تطابق با مهارت‌های عمومی پروژه و ظرفیت زمانی آزاد.';

  if (lower.includes('دیتابیس') || lower.includes('sql') || lower.includes('بک‌اند') || lower.includes('fastapi') || lower.includes('api')) {
    bestMember = state.memberProfiles.find(m => m.name.includes('آرمان')) || bestMember;
    complexity = 'زیاد';
    estTime = '06:00:00';
    reason = 'تطابق مستقیم با مهارت‌های Python، FastAPI و SQLAlchemy و ۸ ساعت ظرفیت آزاد.';
  } else if (lower.includes('طراحی') || lower.includes('ui') || lower.includes('فرانت') || lower.includes('رنگ') || lower.includes('css')) {
    bestMember = state.memberProfiles.find(m => m.name.includes('نیکا')) || bestMember;
    complexity = 'متوسط';
    estTime = '04:00:00';
    reason = 'تطابق کامل با تخصص UI/UX و طراحی سیستم دیزاین سبز و طلایی.';
  } else if (lower.includes('تست') || lower.includes('گزارش') || lower.includes('تحلیل')) {
    bestMember = state.memberProfiles.find(m => m.name.includes('تارا')) || bestMember;
    complexity = 'کم';
    estTime = '02:30:00';
    reason = 'تطابق با مهارت‌های تحلیل سیستم، مستندسازی و تست کیفیت.';
  }

  const newRun = {
    id: 'run-' + Date.now(),
    prompt: promptText,
    suggestedAssignee: bestMember.name,
    complexity,
    estimatedTime: estTime,
    confidence: 92 + Math.floor(Math.random() * 7),
    reasoning: reason,
    createdAt: 'اکنون'
  };

  state.aiAgentRuns.unshift(newRun);
  inp.value = '';
  saveState();

  const activeBox = document.getElementById('aiActiveSuggestionBox');
  activeBox.style.display = 'block';
  activeBox.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
      <strong style="color:var(--dark-green);"><i class="fa-solid fa-sparkles"></i> پیشنهاد آماده برای ایجاد تسک: «${escapeHtml(newRun.prompt)}»</strong>
      <button class="btn-green" onclick="addAiSuggestedTaskToBoard('${newRun.id}')">تایید و افزودن به کانبان</button>
    </div>
    <div style="font-size:13px;">مسئول پیشنهادی: <b>${escapeHtml(newRun.suggestedAssignee)}</b> | پیچیدگی: <b>${newRun.complexity}</b> | استدلال: ${escapeHtml(newRun.reasoning)}</div>
  `;

  renderAiAgentView();
}

function addAiSuggestedTaskToBoard(runId) {
  const run = state.aiAgentRuns.find(r => r.id === runId);
  if (!run) return;

  const sheet = getActiveSheet();
  if (!sheet.lists.length) {
    sheet.lists.push({
      id: 'list-' + Date.now(),
      title: 'لیست اسپرینت هوشمند',
      sections: { todo: [], doing: [], done: [] }
    });
  }

  sheet.lists[0].sections.todo.push({
    id: 'task-' + Date.now(),
    title: run.prompt,
    description: `ایجاد شده توسط Odysseus AI Agent.\nاستدلال: ${run.reasoning}`,
    creator: run.suggestedAssignee,
    createdAt: 'اکنون (توسط AI)',
    labelColor: '#7bb661',
    dueDate: '۲۸ آبان',
    complexity: run.complexity,
    dependencyTitle: '',
    adminApproved: true,
    timeLogged: run.estimatedTime,
    files: [],
    checklist: [{ text: 'بررسی اولیه نیازمندی‌ها', done: false }],
    comments: []
  });

  addTimelineLog('Odysseus AI', `افزودن هوشمند تسک «${run.prompt}» برای ${run.suggestedAssignee}`);
  saveState();
  switchMainMenu('tasks');
  renderBoard();
}

// ================= ۵. پنل گزارش‌ها و تحلیل عملکرد (Analytics Module) =================
function renderAnalyticsView() {
  const allTasks = getAllTasksInActiveSheet();
  const sheet = getActiveSheet();
  let doneCount = 0;
  sheet.lists.forEach(l => { doneCount += (l.sections.done || []).length; });
  const totalCount = allTasks.length;
  const doneRate = totalCount ? Math.round((doneCount / totalCount) * 100) : 0;
  const approvedCount = allTasks.filter(t => t.adminApproved).length;

  let totalSec = 0;
  state.workTimes.forEach(w => { totalSec += parseDurationToSeconds(w.duration); });

  const kpiGrid = document.getElementById('analyticsKpiGrid');
  if (kpiGrid) {
    kpiGrid.innerHTML = `
      <div class="kpi-card">
        <span style="color:var(--text-muted); font-size:13px;">کل تسک‌های صفحه فعال</span>
        <span class="kpi-value">${toFaNum(totalCount)}</span>
        <span class="badge-pill">نرخ تکمیل: ${toFaNum(doneRate)}٪</span>
      </div>
      <div class="kpi-card">
        <span style="color:var(--text-muted); font-size:13px;">تسک‌های تایید شده مدیر</span>
        <span class="kpi-value">${toFaNum(approvedCount)}</span>
        <span class="badge-pill gold">کنترل کیفیت</span>
      </div>
      <div class="kpi-card">
        <span style="color:var(--text-muted); font-size:13px;">مجموع زمان‌های کاری ثبت‌شده</span>
        <span class="kpi-value">${formatSecondsToHHMMSS(totalSec)}</span>
        <span class="badge-pill">ساعت نفر</span>
      </div>
      <div class="kpi-card">
        <span style="color:var(--text-muted); font-size:13px;">تحلیل‌های هوشمند AI Agent</span>
        <span class="kpi-value">${toFaNum((state.aiAgentRuns || []).length)}</span>
        <span class="badge-pill gold">فعال</span>
      </div>
    `;
  }

  const indBox = document.getElementById('analyticsIndividualList');
  if (indBox) {
    indBox.innerHTML = (state.memberProfiles || []).map(m => `
      <div style="background:var(--bg-body); padding:10px 14px; border-radius:var(--radius-md); border:1px solid var(--border-color);">
        <div style="display:flex; justify-content:space-between; margin-bottom:6px;">
          <strong>${escapeHtml(m.name)} <small style="color:var(--text-muted);">(${escapeHtml(m.role)})</small></strong>
          <span class="badge-pill">بهره‌وری: ${toFaNum(m.efficiency)}٪</span>
        </div>
        <div class="progress-bar-track"><div class="progress-bar-fill" style="width:${m.efficiency}%;"></div></div>
        <div style="font-size:11.5px; color:var(--text-muted); margin-top:6px;">
          مهارت‌ها: ${escapeHtml((m.skills || []).join('، '))} | ظرفیت: ${toFaNum(m.capacityHours)} ساعت/روز
        </div>
      </div>
    `).join('');
  }

  const deptBox = document.getElementById('analyticsDepartmentList');
  if (deptBox) {
    deptBox.innerHTML = (state.departments || []).map(d => `
      <div style="background:var(--bg-body); padding:10px 14px; border-radius:var(--radius-md); border:1px solid var(--border-color);">
        <div style="display:flex; justify-content:space-between; margin-bottom:6px;">
          <strong>${escapeHtml(d.name)}</strong>
          <span style="font-weight:700; color:var(--dark-green);">${toFaNum(d.progress || 75)}٪</span>
        </div>
        <div class="progress-bar-track"><div class="progress-bar-fill" style="width:${d.progress || 75}%;"></div></div>
        <div style="font-size:11.5px; color:var(--text-muted); margin-top:6px;">
          مدیر دپارتمان: ${escapeHtml(d.head)} | تعداد اعضا: ${toFaNum(d.membersCount)} نفر
        </div>
      </div>
    `).join('');
  }
}

// ================= ۶. ماژول گفتگوها (Chat System) =================
function renderChatSidebarList() {
  const container = document.getElementById('chatChannelsList');
  if (!container) return;
  container.innerHTML = state.chats.map(c => `
    <div class="sub-nav-item ${c.id === state.activeChatId ? 'active-sub' : ''}"
         onclick="openChatRoom('${c.id}')"
         oncontextmenu="openChatContextMenu(event, '${c.id}')">
      <span style="flex:1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">• ${escapeHtml(c.title)}</span>
      <button class="chat-del-x" title="حذف گفتگو" onclick="deleteChatChannel(event, '${c.id}')">×</button>
    </div>
  `).join('');
}

function deleteChatChannel(e, chatId) {
  if (e) e.stopPropagation();
  state.chats = state.chats.filter(c => c.id !== chatId);
  if (state.activeChatId === chatId) state.activeChatId = state.chats.length ? state.chats[0].id : null;
  saveState();
  renderChatSidebarList();
  if (document.getElementById('chatModuleView').classList.contains('active-view')) renderActiveChatRoom();
}

function deleteActiveChatRoom() {
  if (!state.activeChatId) return;
  deleteChatChannel(null, state.activeChatId);
}

function renameChatChannel(chatId) {
  const chat = state.chats.find(c => c.id === chatId);
  if (!chat) return;
  const newName = prompt('عنوان جدید گفتگو:', chat.title);
  if (newName && newName.trim()) {
    chat.title = newName.trim();
    saveState();
    renderChatSidebarList();
    renderActiveChatRoom();
  }
}

function openNewChatModal(e) {
  if (e) e.stopPropagation();
  document.getElementById('newChatTitleInput').value = '';
  document.getElementById('newChatMemberSearch').value = '';
  renderChatModalMembers('');
  document.getElementById('newChatModalOverlay').classList.add('show');
  document.getElementById('newChatTitleInput').focus();
}

function closeNewChatModal() {
  document.getElementById('newChatModalOverlay').classList.remove('show');
}

function renderChatModalMembers(query) {
  const q = (query || '').trim().toLowerCase();
  const box = document.getElementById('newChatMembersChecklist');
  const filtered = state.allMembers.filter(m => m.toLowerCase().includes(q));
  box.innerHTML = filtered.map(m => `
    <label style="display:flex; align-items:center; gap:8px; padding:4px 0; cursor:pointer;">
      <input type="checkbox" class="new-chat-member-chk" value="${escapeHtml(m)}" checked>
      <span>${escapeHtml(m)}</span>
    </label>
  `).join('');
}

function filterChatModalMembers(val) { renderChatModalMembers(val); }

function createNewChatSubmit() {
  const titleInput = document.getElementById('newChatTitleInput').value.trim();
  state.chatAutoCounter = (state.chatAutoCounter || 0) + 1;
  const finalTitle = titleInput || `گفتگوی ${toFaNum(state.chatAutoCounter)}`;

  const selectedMembers = Array.from(document.querySelectorAll('.new-chat-member-chk:checked')).map(el => el.value);
  if (!selectedMembers.length) selectedMembers.push(state.user.name);

  const newChat = { id: 'chat-' + Date.now(), title: finalTitle, members: selectedMembers, files: [], messages: [] };
  state.chats.push(newChat);
  state.activeChatId = newChat.id;
  saveState();
  closeNewChatModal();
  renderChatSidebarList();
  openChatRoom(newChat.id);
}

function openChatRoom(chatId) {
  state.activeChatId = chatId;
  saveState();
  renderChatSidebarList();
  switchMainMenu('chats');
  renderActiveChatRoom();
}

function renderActiveChatRoom() {
  const delBtn = document.getElementById('deleteActiveChatHeaderBtn');
  if (!state.chats.length) {
    delBtn.style.display = 'none';
    document.getElementById('activeChatRoomTitle').textContent = 'هیچ گفتگویی فعال نیست';
    document.getElementById('chatMembersCount').textContent = '';
    document.getElementById('chatRoomMembersList').innerHTML = '';
    document.getElementById('chatRoomFilesList').innerHTML = '';
    document.getElementById('chatMessagesContainer').innerHTML = `
      <div class="chat-empty-placeholder">
        <i class="fa-regular fa-comments" style="font-size:36px; color:var(--primary-green); margin-bottom:10px; display:block;"></i>
        <div>برای شروع، از منوی سمت راست روی دکمه <b>+</b> کنار «گفتگوها» کلیک کنید.</div>
      </div>
    `;
    return;
  }

  delBtn.style.display = 'inline-flex';
  const chat = state.chats.find(c => c.id === state.activeChatId) || state.chats[0];
  state.activeChatId = chat.id;

  document.getElementById('activeChatRoomTitle').textContent = chat.title;
  document.getElementById('chatMembersCount').textContent = `${toFaNum(chat.members.length)} نفر`;

  document.getElementById('chatRoomMembersList').innerHTML = chat.members.map((m, idx) => `
    <div class="chat-member-row">
      <div style="display:flex; align-items:center; gap:8px;">
        <div class="avatar-xs">${m[0]}</div>
        <span>${escapeHtml(m)}</span>
      </div>
      ${chat.members.length > 1 ? `<button class="corner-close-btn" onclick="removeMemberFromActiveChat(${idx})">×</button>` : ''}
    </div>
  `).join('');

  document.getElementById('chatRoomFilesList').innerHTML = chat.files.length
    ? chat.files.map((f, idx) => `
        <div style="display:flex; justify-content:space-between; align-items:center; padding:4px 0;">
          <span><i class="fa-regular fa-file"></i> ${escapeHtml(f)}</span>
          <button class="corner-close-btn" onclick="chatRemoveFile(${idx})">×</button>
        </div>`).join('')
    : 'فایلی در این گفتگو ارسال نشده است.';

  const msgBox = document.getElementById('chatMessagesContainer');
  if (!chat.messages.length) {
    msgBox.innerHTML = `<div class="chat-empty-placeholder">هنوز پیامی در «${escapeHtml(chat.title)}» ارسال نشده است.</div>`;
  } else {
    msgBox.innerHTML = chat.messages.map((m, idx) => `
      <div class="chat-bubble">
        <div class="chat-bubble-meta">
          <span>${escapeHtml(m.sender)}</span>
          <div style="display:flex; align-items:center; gap:6px;">
            <span style="color:var(--text-muted); font-weight:400;">${escapeHtml(m.time)}</span>
            <button class="corner-close-btn" onclick="deleteChatMessage(${idx})">×</button>
          </div>
        </div>
        <div>${escapeHtml(m.text)}</div>
      </div>
    `).join('');
    msgBox.scrollTop = msgBox.scrollHeight;
  }
}

function addMemberToActiveChat() {
  if (!state.chats.length) return;
  const inp = document.getElementById('addChatMemberInput');
  const name = inp.value.trim();
  if (!name) return;
  const chat = state.chats.find(c => c.id === state.activeChatId);
  if (chat && !chat.members.includes(name)) chat.members.push(name);
  inp.value = '';
  saveState();
  renderActiveChatRoom();
}

function removeMemberFromActiveChat(idx) {
  const chat = state.chats.find(c => c.id === state.activeChatId);
  if (!chat) return;
  chat.members.splice(idx, 1);
  saveState();
  renderActiveChatRoom();
}

function chatRemoveFile(idx) {
  const chat = state.chats.find(c => c.id === state.activeChatId);
  if (!chat) return;
  chat.files.splice(idx, 1);
  saveState();
  renderActiveChatRoom();
}

function deleteChatMessage(idx) {
  const chat = state.chats.find(c => c.id === state.activeChatId);
  if (!chat) return;
  chat.messages.splice(idx, 1);
  saveState();
  renderActiveChatRoom();
}

function sendChatRoomMessage() {
  if (!state.chats.length) { openNewChatModal(); return; }
  const chat = state.chats.find(c => c.id === state.activeChatId) || state.chats[0];
  const textarea = document.getElementById('chatMessageTextarea');
  const text = textarea.value.trim();
  if (!text) return;

  chat.messages.push({ sender: state.user.name, text, time: 'اکنون' });
  textarea.value = '';
  saveState();
  renderActiveChatRoom();
}

function insertMentionInChat() {
  const ta = document.getElementById('chatMessageTextarea');
  ta.value += ` @${state.user.name} `;
  ta.focus();
}

function handleChatFileUpload(input) {
  if (!input.files.length || !state.chats.length) return;
  const chat = state.chats.find(c => c.id === state.activeChatId) || state.chats[0];
  const fileName = input.files[0].name;
  chat.files.push(fileName);
  chat.messages.push({ sender: state.user.name, text: `📎 فایل پیوست شد: ${fileName}`, time: 'اکنون' });
  saveState();
  renderActiveChatRoom();
}

// ================= ۷. صفحه زمان‌های کاری (Work Times) =================
function getAllTasksInActiveSheet() {
  const sheet = getActiveSheet();
  const tasks = [];
  if (!sheet) return tasks;
  sheet.lists.forEach(l => {
    ['todo', 'doing', 'done'].forEach(k => {
      (l.sections[k] || []).forEach(t => tasks.push(t));
    });
  });
  return tasks;
}

function parseDurationToSeconds(str) {
  const clean = String(str || '00:00:00').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const parts = clean.split(':').map(Number);
  if (parts.length === 3) return (parts[0] * 3600) + (parts[1] * 60) + (parts[2] || 0);
  if (parts.length === 2) return (parts[0] * 3600) + (parts[1] * 60);
  return (Number(clean) || 1) * 3600;
}

function formatSecondsToHHMMSS(totalSec) {
  const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return toFaNum(`${h}:${m}:${s}`);
}

function renderWorkTimesView() {
  const taskSelect = document.getElementById('wtTaskSelect');
  if (!taskSelect) return;
  const allTasks = getAllTasksInActiveSheet();

  taskSelect.innerHTML = `<option value="">انتخاب کار (تسک)...</option>` +
    allTasks.map(t => `<option value="${escapeHtml(t.title)}">${escapeHtml(t.title)}</option>`).join('');

  let totalSeconds = 0;
  state.workTimes.forEach(w => { totalSeconds += parseDurationToSeconds(w.duration); });
  document.getElementById('wtTotalBadge').textContent = `زمان: ${formatSecondsToHHMMSS(totalSeconds)}`;

  const listEl = document.getElementById('wtRecordsList');
  if (!state.workTimes.length) {
    listEl.innerHTML = `<div style="padding:28px; text-align:center; color:var(--text-muted);">هنوز زمان کاری ثبت نشده است. از نوار بالا زمان جدید اضافه کنید.</div>`;
    return;
  }

  listEl.innerHTML = state.workTimes.map((item, idx) => `
    <div class="wt-row">
      <span style="font-weight:700;">${escapeHtml(item.taskTitle)}</span>
      <span style="color:var(--text-muted);">${escapeHtml(item.description)}</span>
      <span>${escapeHtml(item.user)}</span>
      <span style="color:var(--dark-green); font-weight:700;">${toFaNum(item.duration)}</span>
      <button class="corner-close-btn" onclick="removeWorkTime(${idx})">×</button>
    </div>
  `).join('');
}

function addWorkTimeRecord() {
  const timeVal = document.getElementById('wtTimeInput').value.trim() || '01:00:00';
  const descVal = document.getElementById('wtDescSelect').value;
  const taskVal = document.getElementById('wtTaskSelect').value || 'کار عمومی پروژه';

  state.workTimes.unshift({ taskTitle: taskVal, description: descVal, user: state.user.name, duration: timeVal });
  document.getElementById('wtTimeInput').value = '';
  saveState();
  renderWorkTimesView();
}

function removeWorkTime(idx) {
  state.workTimes.splice(idx, 1);
  saveState();
  renderWorkTimesView();
}

function exportWorkTimes() {
  alert('گزارش زمان‌های کاری آماده دریافت شد.');
}

// ================= ۸. تنظیمات جامع (پروژه/سازمان/داده، دپارتمان‌ها، نقش‌ها و RBAC) =================
function openSettingsTab(tabKey) {
  const drop = document.getElementById('profileDropdown');
  if (drop) drop.classList.remove('show');
  switchMainMenu('settings');
  switchSettingsMainTab(tabKey);
}

function switchSettingsMainTab(tabKey) {
  document.querySelectorAll('.settings-main-tab').forEach(el => {
    el.classList.toggle('active', el.getAttribute('data-tab') === tabKey);
  });

  document.getElementById('settingsTabProject').style.display = tabKey === 'project' ? 'block' : 'none';
  document.getElementById('settingsTabDepartments').style.display = tabKey === 'departments' ? 'block' : 'none';
  document.getElementById('settingsTabTeams').style.display = tabKey === 'teams' ? 'block' : 'none';
  document.getElementById('settingsTabIntegrations').style.display = tabKey === 'integrations' ? 'block' : 'none';

  if (tabKey === 'project') {
    const firstSub = document.querySelector('#projectSubTabs .settings-sub-tab');
    switchProjectSubTab('overview', firstSub);
  } else if (tabKey === 'departments') {
    renderDepartmentsSettings();
  } else if (tabKey === 'teams') {
    renderTeamsSettings();
  }
}

function switchProjectSubTab(subKey, tabEl) {
  document.querySelectorAll('#projectSubTabs .settings-sub-tab').forEach(el => el.classList.remove('active'));
  if (tabEl) tabEl.classList.add('active');

  const box = document.getElementById('projectSubTabContent');
  const activeProj = getActiveProject();

  if (subKey === 'overview') {
    box.innerHTML = `
      <div style="max-width:520px; display:flex; flex-direction:column; gap:14px;">
        <div>
          <label style="display:block; margin-bottom:5px; font-weight:700;">عنوان پروژه فعال</label>
          <input type="text" id="setProjTitleInput" class="input-field" value="${escapeHtml(activeProj.title)}">
        </div>
        <div>
          <label style="display:block; margin-bottom:5px; font-weight:700;">نام سازمان</label>
          <input type="text" id="setOrgNameInput" class="input-field" value="${escapeHtml(state.organization.name)}">
        </div>
        <div>
          <label style="display:block; margin-bottom:5px; font-weight:700;">هدف کلان سازمان (Organizational Goal)</label>
          <input type="text" id="setOrgGoalInput" class="input-field" value="${escapeHtml(state.organization.goal)}">
        </div>
        <div>
          <button class="btn-green" onclick="saveProjectOverviewSettings()">
            <i class="fa-solid fa-floppy-disk"></i> ذخیره اطلاعات پروژه و سازمان
          </button>
        </div>
      </div>
    `;
  } else if (subKey === 'categories') {
    const cats = state.organization.categories || [];
    box.innerHTML = `
      <div style="max-width:520px;">
        <h4 style="color:var(--dark-green); margin-bottom:10px;">مدیریت دسته‌بندی‌ها و تگ‌های داده سازمان (Data Categories)</h4>
        <div style="display:flex; gap:8px; margin-bottom:14px;">
          <input type="text" id="newOrgCatInput" class="input-field" placeholder="دسته‌بندی جدید...">
          <button class="btn-green" onclick="addOrgCategory()">افزودن</button>
        </div>
        <div class="skills-tags-wrap">
          ${cats.map((c, idx) => `<span class="skill-chip">${escapeHtml(c)} <button onclick="removeOrgCategory(${idx})" style="color:var(--danger);font-weight:bold;">×</button></span>`).join('')}
        </div>
      </div>
    `;
  } else if (subKey === 'sections') {
    box.innerHTML = `<div style="padding:16px; background:var(--bg-body); border-radius:var(--radius-md); border:1px solid var(--border-color); font-weight:700;">بخش‌های استاندارد کانبان: برای انجام (Todo)، در حال انجام (Doing)، انجام شده (Done)</div>`;
  } else if (subKey === 'advanced') {
    box.innerHTML = `
      <div style="display:flex; gap:12px; flex-wrap:wrap;">
        <button class="btn-green" onclick="exportFullStateJson()"><i class="fa-solid fa-download"></i> دانلود پشتیبان کامل داده‌ها (JSON)</button>
        <button class="btn-outline" style="color:var(--danger); border-color:var(--danger);" onclick="resetFullDemoData()"><i class="fa-solid fa-rotate-left"></i> بازنشانی کامل داده‌های دمو</button>
      </div>
    `;
  }
}

function saveProjectOverviewSettings() {
  const pTitle = document.getElementById('setProjTitleInput').value.trim();
  const oName = document.getElementById('setOrgNameInput').value.trim();
  const oGoal = document.getElementById('setOrgGoalInput').value.trim();
  const activeProj = getActiveProject();
  if (pTitle) activeProj.title = pTitle;
  if (oName) state.organization.name = oName;
  if (oGoal) state.organization.goal = oGoal;
  saveState();
  renderUserProfileHeader();
  alert('اطلاعات پروژه و سازمان ذخیره شد.');
}

function addOrgCategory() {
  const inp = document.getElementById('newOrgCatInput');
  const val = inp.value.trim();
  if (!val) return;
  state.organization.categories.push(val);
  saveState();
  switchProjectSubTab('categories');
}

function removeOrgCategory(idx) {
  state.organization.categories.splice(idx, 1);
  saveState();
  switchProjectSubTab('categories');
}

function exportFullStateJson() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'odysseus-backup.json';
  a.click();
}

function resetFullDemoData() {
  if (confirm('آیا از بازنشانی کل داده‌های سیستم به حالت اولیه اطمینان دارید؟')) {
    localStorage.removeItem(STORAGE_KEY);
    location.reload();
  }
}

// مدیریت دپارتمان‌ها
function renderDepartmentsSettings() {
  const box = document.getElementById('departmentsSettingsList');
  if (!box) return;
  box.innerHTML = state.departments.map((d, idx) => `
    <div style="background:var(--bg-body); border:1px solid var(--border-color); border-radius:var(--radius-md); padding:14px; display:flex; justify-content:space-between; align-items:flex-start;">
      <div>
        <div style="font-weight:700; font-size:15px; color:var(--dark-green); margin-bottom:4px;">${escapeHtml(d.name)}</div>
        <div style="font-size:12.5px; color:var(--text-muted);">مدیر: ${escapeHtml(d.head)} | اعضا: ${toFaNum(d.membersCount)} نفر</div>
      </div>
      ${state.departments.length > 1 ? `<button class="corner-close-btn" onclick="deleteDepartment(${idx})">×</button>` : ''}
    </div>
  `).join('');
}

function addNewDepartment() {
  const nameInp = document.getElementById('newDeptTitleInput');
  const headInp = document.getElementById('newDeptHeadInput');
  const name = nameInp.value.trim();
  if (!name) return nameInp.focus();

  state.departments.push({
    id: 'dept-' + Date.now(),
    name,
    head: headInp.value.trim() || state.user.name,
    membersCount: 1,
    progress: 50
  });
  nameInp.value = '';
  headInp.value = '';
  saveState();
  renderDepartmentsSettings();
}

function deleteDepartment(idx) {
  if (state.departments.length <= 1) return;
  state.departments.splice(idx, 1);
  saveState();
  renderDepartmentsSettings();
}

// مدیریت نقش‌ها و مجوزهای دسترسی (RBAC)
function renderTeamsSettings() {
  const listContainer = document.getElementById('teamsListContainer');
  if (!listContainer) return;
  const activeTeam = state.teams.find(t => t.id === state.selectedTeamId) || state.teams[0];
  state.selectedTeamId = activeTeam.id;

  listContainer.innerHTML = state.teams.map(team => `
    <div class="team-list-item ${team.id === state.selectedTeamId ? 'active' : ''}" onclick="selectTeamItem('${team.id}')">
      <span><i class="fa-solid fa-shield-halved" style="margin-left:6px; color:var(--gold-accent);"></i> ${escapeHtml(team.title)}</span>
      <div style="display:flex; align-items:center; gap:6px;">
        <span style="font-size:12px; color:var(--text-muted);">${toFaNum(team.members.length)} نفر</span>
        ${state.teams.length > 1 ? `<button class="corner-close-btn" onclick="deleteTeamItem(event, '${team.id}')">×</button>` : ''}
      </div>
    </div>
  `).join('');

  document.getElementById('selectedTeamHeader').textContent = `نقش انتخاب‌شده: ${activeTeam.title}`;
  document.getElementById('selectedRoleGoalInput').value = activeTeam.goal || '';

  const perms = activeTeam.permissions || [];
  const matrix = document.getElementById('rolePermissionsMatrix');
  matrix.innerHTML = ALL_PERMISSIONS.map(p => `
    <label class="filter-check-label">
      <input type="checkbox" ${perms.includes(p.key) ? 'checked' : ''} onchange="toggleRolePermission('${p.key}', this.checked)">
      <span>${escapeHtml(p.label)}</span>
    </label>
  `).join('');

  const memBox = document.getElementById('teamMembersContainer');
  memBox.innerHTML = activeTeam.members.map((m, idx) => `
    <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 12px; background:var(--bg-card); border:1px solid var(--border-color); border-radius:var(--radius-md); margin-bottom:6px;">
      <div style="display:flex; align-items:center; gap:8px;">
        <div class="avatar-xs">${m[0]}</div>
        <span>${escapeHtml(m)}</span>
      </div>
      <button class="corner-close-btn" onclick="removeMemberFromTeam(${idx})">×</button>
    </div>
  `).join('');
}

function selectTeamItem(teamId) {
  state.selectedTeamId = teamId;
  renderTeamsSettings();
}

function saveSelectedRoleGoal(val) {
  const activeTeam = state.teams.find(t => t.id === state.selectedTeamId);
  if (!activeTeam) return;
  activeTeam.goal = val.trim();
  saveState();
}

function toggleRolePermission(permKey, isChecked) {
  const activeTeam = state.teams.find(t => t.id === state.selectedTeamId);
  if (!activeTeam) return;
  activeTeam.permissions = activeTeam.permissions || [];
  if (isChecked && !activeTeam.permissions.includes(permKey)) {
    activeTeam.permissions.push(permKey);
  } else if (!isChecked) {
    activeTeam.permissions = activeTeam.permissions.filter(k => k !== permKey);
  }
  saveState();
}

function deleteTeamItem(e, teamId) {
  if (e) e.stopPropagation();
  if (state.teams.length <= 1) return;
  state.teams = state.teams.filter(t => t.id !== teamId);
  if (state.selectedTeamId === teamId) state.selectedTeamId = state.teams[0].id;
  saveState();
  renderTeamsSettings();
}

function addNewTeam() {
  const inp = document.getElementById('newTeamTitleInput');
  const title = inp.value.trim();
  if (!title) return inp.focus();

  const newTeam = {
    id: 'team-' + Date.now(),
    title,
    goal: 'انجام وظایف تخصصی محول‌شده در پروژه',
    permissions: ['run_ai_agent'],
    members: [state.user.name]
  };
  state.teams.push(newTeam);
  state.selectedTeamId = newTeam.id;
  inp.value = '';
  saveState();
  renderTeamsSettings();
}

function addMemberToSelectedTeam() {
  const inp = document.getElementById('newTeamMemberInput');
  const name = inp.value.trim();
  if (!name) return inp.focus();

  const team = state.teams.find(t => t.id === state.selectedTeamId);
  if (team && !team.members.includes(name)) team.members.push(name);
  if (!state.allMembers.includes(name)) state.allMembers.push(name);
  inp.value = '';
  saveState();
  renderTeamsSettings();
}

function removeMemberFromTeam(idx) {
  const team = state.teams.find(t => t.id === state.selectedTeamId);
  if (!team) return;
  team.members.splice(idx, 1);
  saveState();
  renderTeamsSettings();
}

function toggleConnectBtn(btn) {
  if (btn.classList.contains('btn-green')) {
    btn.className = 'btn-gold';
    btn.innerHTML = '<i class="fa-solid fa-check"></i> متصل شد';
  } else {
    btn.className = 'btn-green';
    btn.textContent = 'اتصال';
  }
}

// ================= ۹. منوهای راست‌کلیک و جابجایی بین نماهای فضای کاری =================
function openChatContextMenu(e, chatId) {
  showContextMenu(e, [
    { label: 'باز کردن گفتگو', icon: 'fa-regular fa-comments', action: () => openChatRoom(chatId) },
    { label: 'تغییر نام گفتگو', icon: 'fa-solid fa-pen', action: () => renameChatChannel(chatId) },
    { label: 'حذف گفتگو', icon: 'fa-solid fa-trash-can', danger: true, action: () => deleteChatChannel(null, chatId) }
  ]);
}

function openSheetContextMenu(e, sheetId) {
  const items = [
    { label: 'تغییر نام صفحه', icon: 'fa-solid fa-pen', action: () => renameSheetById(sheetId) },
    { label: 'ایجاد صفحه جدید', icon: 'fa-solid fa-plus', action: () => toggleNewSheetPopover(e) }
  ];
  if (state.sheets.length > 1) {
    items.push({ label: 'حذف صفحه', icon: 'fa-solid fa-trash-can', danger: true, action: () => deleteSheetById(null, sheetId) });
  }
  showContextMenu(e, items);
}

function openListContextMenu(e, listId) {
  showContextMenu(e, [
    { label: 'افزودن تسک در «برای انجام»', icon: 'fa-solid fa-plus', action: () => openInlineTaskForm(listId, 'todo') },
    { label: 'تغییر نام لیست', icon: 'fa-solid fa-pen', action: () => renameListColumn(listId) },
    { label: 'حذف لیست', icon: 'fa-solid fa-trash-can', danger: true, action: () => deleteListColumn(listId) }
  ]);
}

function openTaskContextMenu(e, listId, secKey, taskId) {
  showContextMenu(e, [
    { label: 'باز کردن جزئیات تسک', icon: 'fa-solid fa-up-right-from-square', action: () => openTaskModal(listId, secKey, taskId) },
    { label: 'انتقال به: برای انجام', icon: 'fa-regular fa-circle', action: () => moveTaskSectionDirect(listId, secKey, 'todo', taskId) },
    { label: 'انتقال به: در حال انجام', icon: 'fa-solid fa-spinner', action: () => moveTaskSectionDirect(listId, secKey, 'doing', taskId) },
    { label: 'انتقال به: انجام شده', icon: 'fa-solid fa-circle-check', action: () => moveTaskSectionDirect(listId, secKey, 'done', taskId) },
    { label: 'حذف تسک', icon: 'fa-solid fa-trash-can', danger: true, action: () => deleteTaskDirect(null, listId, secKey, taskId) }
  ]);
}

function switchMainMenu(menuKey) {
  document.querySelectorAll('.ws-sidebar .nav-item').forEach(el => el.classList.remove('active'));
  const navMap = {
    tasks: 'nav-tasks',
    ai: 'nav-ai',
    analytics: 'nav-analytics',
    timesheet: 'nav-timesheet',
    chats: 'nav-chats',
    settings: 'nav-settings'
  };
  const navEl = document.getElementById(navMap[menuKey]);
  if (navEl) navEl.classList.add('active');

  document.getElementById('kanbanBoardView').style.display = menuKey === 'tasks' ? 'flex' : 'none';
  document.getElementById('aiAgentView').classList.toggle('active-view', menuKey === 'ai');
  document.getElementById('analyticsView').classList.toggle('active-view', menuKey === 'analytics');
  document.getElementById('workTimesView').classList.toggle('active-view', menuKey === 'timesheet');
  document.getElementById('chatModuleView').classList.toggle('active-view', menuKey === 'chats');
  document.getElementById('settingsModuleView').classList.toggle('active-view', menuKey === 'settings');

  if (menuKey === 'ai') renderAiAgentView();
  if (menuKey === 'analytics') renderAnalyticsView();
  if (menuKey === 'timesheet') renderWorkTimesView();
  if (menuKey === 'chats') renderActiveChatRoom();
}

document.addEventListener('click', (e) => {
  closeContextMenu();
  if (!e.target.closest('#searchWrapper')) {
    document.getElementById('advancedSearchPanel')?.classList.remove('show');
    document.getElementById('searchJalaliPopover')?.classList.remove('show');
  }
  if (!e.target.closest('#profileWrap')) {
    document.getElementById('profileDropdown')?.classList.remove('show');
  }
  if (!e.target.closest('#newSheetPopover') && !e.target.closest('.tab-action-btn')) {
    closeAllPopovers();
  }
});

// ================= ۱۰. راه‌اندازی نهایی کل اپلیکیشن =================
function initApp() {
  applyTheme();
  renderUserProfileHeader();
  initSearchJalaliSelects();
  renderTabs();
  renderBoard();
  renderChatSidebarList();
  setupDraggableAiChat();

  if (state.isAuthenticated) {
    navigateToScreen(state.currentScreen === 'auth' ? 'dashboard' : state.currentScreen);
  } else {
    navigateToScreen('auth');
  }
}

initApp();