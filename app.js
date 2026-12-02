(() => {
  "use strict";

  const STORAGE_KEY = "taskflow_tasks_v1";

  const MONTH_NAMES = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
  ];

  const PRIORITY_META = {
    high: {
      label: "Tinggi",
      badgeClass: "border-red-200 bg-red-50 text-red-700"
    },
    medium: {
      label: "Medium",
      badgeClass: "border-amber-200 bg-amber-50 text-amber-700"
    },
    low: {
      label: "Rendah",
      badgeClass: "border-blue-200 bg-blue-50 text-blue-700"
    }
  };

  const TASK_TIMING_TONES = [
    "text-zinc-500",
    "text-amber-700",
    "text-red-700",
    "text-emerald-700"
  ];

  const today = new Date();

  const state = {
    tasks: [],
    order: [],
    editingTaskId: null,
    filters: {
      status: "all",
      priority: "all",
      selectedDate: null
    },
    calendar: {
      currentYear: today.getFullYear(),
      currentMonth: today.getMonth()
    }
  };

  const dom = {
    liveClockDate: document.getElementById("live-clock-date"),
    liveClockTime: document.getElementById("live-clock-time"),
    calendarMonthLabel: document.getElementById("calendar-month-label"),
    calendarGrid: document.getElementById("calendar-grid"),
    prevMonthBtn: document.getElementById("prev-month-btn"),
    nextMonthBtn: document.getElementById("next-month-btn"),
    todayBtn: document.getElementById("today-btn"),
    calendarFilterBanner: document.getElementById("calendar-filter-banner"),
    exportJsonBtn: document.getElementById("export-json-btn"),
    importJsonBtn: document.getElementById("import-json-btn"),
    importFileInput: document.getElementById("import-file-input"),
    selectedDateLabel: document.getElementById("selected-date-label"),
    resetDateFilterBtn: document.getElementById("reset-date-filter-btn"),

    openNewTaskBtn: document.getElementById("open-new-task-btn"),
    newTaskDialog: document.getElementById("new-task-dialog"),
    cancelNewTaskBtn: document.getElementById("cancel-new-task-btn"),
    taskForm: document.getElementById("task-form"),
    titleInput: document.getElementById("task-title"),
    descriptionInput: document.getElementById("task-description"),
    startDateInput: document.getElementById("task-start-date"),
    startDatePickerDate: document.getElementById("task-start-date-date"),
    startDatePickerTime: document.getElementById("task-start-date-time"),
    dueDateInput: document.getElementById("task-due-date"),
    dueDatePickerDate: document.getElementById("task-due-date-date"),
    dueDatePickerTime: document.getElementById("task-due-date-time"),
    prioritySelect: document.getElementById("task-priority"),
    formError: document.getElementById("form-error"),

    editTaskDialog: document.getElementById("edit-task-dialog"),
    editTaskForm: document.getElementById("edit-task-form"),
    editTitleInput: document.getElementById("edit-task-title"),
    editDescriptionInput: document.getElementById("edit-task-description-input"),
    editStartDateInput: document.getElementById("edit-task-start-date"),
    editStartDatePickerDate: document.getElementById("edit-task-start-date-date"),
    editStartDatePickerTime: document.getElementById("edit-task-start-date-time"),
    editDueDateInput: document.getElementById("edit-task-due-date"),
    editDueDatePickerDate: document.getElementById("edit-task-due-date-date"),
    editDueDatePickerTime: document.getElementById("edit-task-due-date-time"),
    editPrioritySelect: document.getElementById("edit-task-priority"),
    editRemainingTime: document.getElementById("edit-remaining-time"),
    editFormError: document.getElementById("edit-form-error"),
    cancelEditBtn: document.getElementById("cancel-edit-btn"),

    statusFilterBtns: document.querySelectorAll(".status-filter-btn"),
    priorityFilter: document.getElementById("priority-filter"),
    toolbarDateInfo: document.getElementById("toolbar-date-info"),
    toolbarDateText: document.getElementById("toolbar-date-text"),
    toolbarResetDateBtn: document.getElementById("toolbar-reset-date-btn"),

    taskList: document.getElementById("task-list"),
    emptyState: document.getElementById("empty-state"),
    emptyStateTitle: document.getElementById("empty-state-title"),
    emptyStateSubtitle: document.getElementById("empty-state-subtitle"),
    deleteConfirmDialog: document.getElementById("delete-confirm-dialog"),
    confirmDeleteBtn: document.getElementById("confirm-delete-btn"),
    statusDialog: document.getElementById("status-dialog"),
    statusDialogTitle: document.getElementById("status-dialog-title"),
    statusDialogDescription: document.getElementById("status-dialog-description")
  };

  let pendingDeleteTaskId = null;

  function renderIcons() {
    if (window.lucide) {
      window.lucide.createIcons({ icons: window.lucide.icons });
    }
  }

  function showStatusDialog(title, message) {
    dom.statusDialogTitle.textContent = title;
    dom.statusDialogDescription.textContent = message;
    dom.statusDialog.showModal();
  }

  function isTaskOverdue(task, now = Date.now()) {
    if (task.completed || !task.dueDate) return false;
    const dueDate = parseTaskDateTime(task.dueDate, true);
    return Boolean(dueDate && now > dueDate.getTime());
  }

  function formatTaskCountdown(milliseconds, roundUp = true) {
    const totalMinutes = Math.max(
      0,
      roundUp ? Math.ceil(milliseconds / 60000) : Math.floor(milliseconds / 60000)
    );
    const days = Math.floor(totalMinutes / 1440);
    const hours = Math.floor((totalMinutes % 1440) / 60);
    const minutes = totalMinutes % 60;
    return `${days}h ${hours}j ${minutes}m`;
  }

  function getTaskTimingInfo(task, now) {
    const startTime = task.startDate ? parseTaskDateTime(task.startDate) : null;
    const dueTime = task.dueDate ? parseTaskDateTime(task.dueDate, true) : null;

    if (task.completed) {
      return { text: "Selesai", tone: "text-emerald-700" };
    }
    if (startTime && now < startTime.getTime()) {
      return {
        text: `Mulai dalam ${formatTaskCountdown(startTime.getTime() - now)}`,
        tone: "text-zinc-500"
      };
    }
    if (dueTime && now > dueTime.getTime()) {
      return {
        text: `Terlambat ${formatTaskCountdown(now - dueTime.getTime(), false)}`,
        tone: "text-red-700"
      };
    }
    if (dueTime) {
      const remaining = dueTime.getTime() - now;
      return {
        text: `Sisa waktu: ${formatTaskCountdown(remaining)}`,
        tone: remaining < 15 * 60 * 1000 ? "text-amber-700" : "text-zinc-500"
      };
    }
    return { text: "Tanpa tenggat", tone: "text-zinc-500" };
  }

  function formatTaskTimingText(timing) {
    return timing.text.replace(/^Sisa waktu:\s*/, "");
  }

  function updateTaskTimingInfo() {
    const now = Date.now();
    const tasksById = new Map(state.tasks.map((task) => [task.id, task]));
    const timingRows = dom.taskList.querySelectorAll(".task-time-info[data-task-id]");

    timingRows.forEach((row) => {
      const task = tasksById.get(row.dataset.taskId);
      if (!task) return;

      const timing = getTaskTimingInfo(task, now);
      const text = row.querySelector("[data-time-text]");
      if (text) text.textContent = formatTaskTimingText(timing);
      row.classList.remove(...TASK_TIMING_TONES);
      row.classList.add(timing.tone);

      const card = row.closest(".task-item");
      const overdue = isTaskOverdue(task, now);
      const overdueBadge = card && card.querySelector("[data-overdue-badge]");
      if (overdueBadge) overdueBadge.classList.toggle("hidden", !overdue);

      const dueDateBadge = card && card.querySelector("[data-due-date-badge]");
      if (dueDateBadge) {
        dueDateBadge.classList.remove("border-red-200", "bg-red-50", "text-red-700");
        dueDateBadge.classList.remove("border-zinc-200", "bg-zinc-100", "text-zinc-700");
        dueDateBadge.classList.add(
          ...(overdue
            ? ["border-red-200", "bg-red-50", "text-red-700"]
            : ["border-zinc-200", "bg-zinc-100", "text-zinc-700"])
        );
      }
    });

    if (state.editingTaskId) {
      const editingTask = tasksById.get(state.editingTaskId);
      if (editingTask) {
        dom.editRemainingTime.textContent = formatTaskTimingText(getTaskTimingInfo(editingTask, now));
      }
    }
  }

  function updateDateTimeMins() {
    const min = formatLocalDateTime(new Date());
    updateDateTimePickerMin(
      dom.startDateInput,
      dom.startDatePickerDate,
      dom.startDatePickerTime,
      min
    );
    updateDateTimePickerMin(
      dom.dueDateInput,
      dom.dueDatePickerDate,
      dom.dueDatePickerTime,
      min
    );
    updateDateTimePickerMin(
      dom.editStartDateInput,
      dom.editStartDatePickerDate,
      dom.editStartDatePickerTime,
      min
    );
    updateDateTimePickerMin(
      dom.editDueDateInput,
      dom.editDueDatePickerDate,
      dom.editDueDatePickerTime,
      min
    );
  }

  function updateDateTimePickerMin(source, dateField, timeField, min) {
    const minDate = min.slice(0, 10);
    source.min = min;
    dateField.min = minDate;
    timeField.min = dateField.value === minDate ? min.slice(11, 16) : "";
  }

  function syncDateTimePickerFromSource(source, dateField, timeField) {
    dateField.value = source.value ? source.value.slice(0, 10) : "";
    timeField.value = source.value && source.value.includes("T")
      ? source.value.slice(11, 16)
      : "";
  }

  function bindDateTimePicker(source, dateField, timeField, isDueDate = false) {
    const updateSource = (changedField) => {
      if (changedField.value && changedField === dateField && !timeField.value) {
        timeField.value = isDueDate ? "23:59" : getNextMinuteDateTime().slice(11, 16);
      } else if (changedField.value && changedField === timeField && !dateField.value) {
        dateField.value = getTodayKey();
      } else if (!changedField.value) {
        if (changedField === dateField) timeField.value = "";
        else dateField.value = "";
      }

      source.value = dateField.value && timeField.value
        ? `${dateField.value}T${timeField.value}`
        : "";
    };

    dateField.addEventListener("change", () => updateSource(dateField));
    timeField.addEventListener("change", () => updateSource(timeField));
  }

  function updateLiveClock() {
    const now = new Date();
    dom.liveClockDate.textContent = new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    }).format(now);
    dom.liveClockTime.dateTime = now.toISOString();
    dom.liveClockTime.textContent = new Intl.DateTimeFormat("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23"
    }).format(now);
    updateDateTimeMins();
  }

  function startRealtimeUpdates() {
    updateLiveClock();
    let calendarDateKey = getTodayKey();
    window.setInterval(() => {
      updateLiveClock();
      updateTaskTimingInfo();
      const currentDateKey = getTodayKey();
      if (currentDateKey !== calendarDateKey) {
        calendarDateKey = currentDateKey;
        renderCalendar();
      }
    }, 1000);
  }

  function generateId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return `task-${crypto.randomUUID()}`;
    }
    return `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function formatDateKey(year, monthIndex, day) {
    const m = String(monthIndex + 1).padStart(2, "0");
    const d = String(day).padStart(2, "0");
    return `${year}-${m}-${d}`;
  }

  function getTodayKey() {
    const now = new Date();
    return formatDateKey(now.getFullYear(), now.getMonth(), now.getDate());
  }

  function formatLocalDateTime(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    const hours = String(date.getHours()).padStart(2, "0");
    const minutes = String(date.getMinutes()).padStart(2, "0");
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  }

  function getNextMinuteDateTime() {
    const date = new Date();
    date.setSeconds(0, 0);
    date.setMinutes(date.getMinutes() + 1);
    return formatLocalDateTime(date);
  }

  function parseTaskDateTime(value, isDueDate = false) {
    if (!value) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return new Date(`${value}T${isDueDate ? "23:59:59" : "00:00:00"}`);
    }
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  function formatDateTimeInput(value, isDueDate = false) {
    if (!value) return "";
    const date = parseTaskDateTime(value, isDueDate);
    return date ? formatLocalDateTime(date) : "";
  }

  function isDateTimeBeforeNow(value, now) {
    const date = parseTaskDateTime(value);
    if (!date) return false;
    const currentSecond = new Date(now);
    currentSecond.setMilliseconds(0);
    return date.getTime() < currentSecond.getTime();
  }

  function validateSchedule(startDate, dueDate, now) {
    const startIsPast = startDate && isDateTimeBeforeNow(startDate, now);
    const dueIsPast = dueDate && isDateTimeBeforeNow(dueDate, now);
    if (startIsPast || dueIsPast) {
      return {
        title: "Waktu sudah terlewat",
        message: "Waktu mulai atau tenggat sudah terlewat. Pilih waktu sekarang atau waktu setelahnya.",
        field: startIsPast ? "start" : "due"
      };
    }

    const startDateTime = startDate ? parseTaskDateTime(startDate) : null;
    const dueDateTime = dueDate ? parseTaskDateTime(dueDate) : null;
    if (startDateTime && dueDateTime && dueDateTime < startDateTime) {
      return {
        title: "Urutan waktu tidak valid",
        message: "Waktu tenggat tidak boleh lebih awal dari waktu mulai.",
        field: "due"
      };
    }
    return null;
  }

  function formatReadableDateTime(value, isDueDate = false) {
    const date = parseTaskDateTime(value, isDueDate);
    if (!date) return value;
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    }).format(date);
  }

  function formatTaskCardDateTime(value, isDueDate = false) {
    const date = parseTaskDateTime(value, isDueDate);
    if (!date) return value;
    const dateLabel = new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric"
    }).format(date);
    const hours = String(date.getHours()).padStart(2, "0");
    const minutes = String(date.getMinutes()).padStart(2, "0");
    return `${dateLabel}, ${hours}.${minutes}`;
  }

  function formatReadableDate(dateStr) {
    if (!dateStr) return "";
    const parts = dateStr.slice(0, 10).split("-");
    if (parts.length !== 3) return dateStr;
    const year = Number(parts[0]);
    const monthIndex = Number(parts[1]) - 1;
    const day = Number(parts[2]);
    return `${day} ${MONTH_NAMES[monthIndex] || ""} ${year}`;
  }

  function isTaskOnDate(task, dateStr) {
    if (!dateStr) return true;
    const startDate = task.startDate ? task.startDate.slice(0, 10) : "";
    const dueDate = task.dueDate ? task.dueDate.slice(0, 10) : "";
    if (startDate && dueDate) {
      return dateStr >= startDate && dateStr <= dueDate;
    }
    if (startDate) {
      return dateStr === startDate;
    }
    if (dueDate) {
      return dateStr === dueDate;
    }
    return false;
  }

  function hasAnyTaskOnDate(dateStr) {
    return state.tasks.some((task) => isTaskOnDate(task, dateStr));
  }

  function loadTasks() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      console.error("Gagal memuat data dari localStorage:", error);
      return [];
    }
  }

  function saveTasks() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.tasks));
    } catch (error) {
      console.error("Gagal menyimpan data ke localStorage:", error);
    }
  }

  function showFormError(message) {
    dom.formError.textContent = message;
    dom.formError.classList.remove("hidden");
  }

  function clearFormError() {
    dom.formError.textContent = "";
    dom.formError.classList.add("hidden");
  }

  function resetNewTaskForm() {
    dom.taskForm.reset();
    dom.startDateInput.value = getNextMinuteDateTime();
    syncDateTimePickerFromSource(
      dom.startDateInput,
      dom.startDatePickerDate,
      dom.startDatePickerTime
    );
    syncDateTimePickerFromSource(
      dom.dueDateInput,
      dom.dueDatePickerDate,
      dom.dueDatePickerTime
    );
    updateDateTimeMins();
    dom.prioritySelect.value = "medium";
    syncCustomSelectPicker(dom.prioritySelect);
    clearFormError();
  }

  function startEditTask(taskId) {
    const task = state.tasks.find((item) => item.id === taskId);
    if (!task) return;

    state.editingTaskId = task.id;
    dom.editTitleInput.value = task.title;
    dom.editDescriptionInput.value = task.description || "";
    dom.editStartDateInput.value = formatDateTimeInput(task.startDate);
    dom.editDueDateInput.value = formatDateTimeInput(task.dueDate, true);
    syncDateTimePickerFromSource(
      dom.editStartDateInput,
      dom.editStartDatePickerDate,
      dom.editStartDatePickerTime
    );
    syncDateTimePickerFromSource(
      dom.editDueDateInput,
      dom.editDueDatePickerDate,
      dom.editDueDatePickerTime
    );
    dom.editPrioritySelect.value = task.priority || "medium";
    syncCustomSelectPicker(dom.editPrioritySelect);
    updateDateTimeMins();
    dom.editRemainingTime.textContent = formatTaskTimingText(getTaskTimingInfo(task, Date.now()));
    clearEditFormError();
    dom.editTaskDialog.showModal();
    dom.editTitleInput.focus();
  }

  function handleFormSubmit(event) {
    event.preventDefault();
    clearFormError();

    const title = dom.titleInput.value.trim();
    const description = dom.descriptionInput.value.trim();
    const startDate = dom.startDateInput.value;
    const dueDate = dom.dueDateInput.value;
    const priority = dom.prioritySelect.value;
    const now = new Date();

    if (!title) {
      showFormError("Judul kegiatan wajib diisi.");
      dom.titleInput.focus();
      return;
    }

    const scheduleError = validateSchedule(startDate, dueDate, now);
    if (scheduleError) {
      showFormError(scheduleError.message);
      showStatusDialog(scheduleError.title, scheduleError.message);
      if (scheduleError.field === "due") dom.dueDateInput.focus();
      else dom.startDateInput.focus();
      return;
    }

    const newTask = {
      id: generateId(),
      title,
      description,
      startDate,
      dueDate,
      priority,
      completed: false,
      createdAt: new Date().toISOString()
    };
    state.tasks.unshift(newTask);
    resetNewTaskForm();
    dom.newTaskDialog.close();

    saveTasks();
    renderAll();
  }

  function showEditFormError(message) {
    dom.editFormError.textContent = message;
    dom.editFormError.classList.remove("hidden");
  }

  function clearEditFormError() {
    dom.editFormError.textContent = "";
    dom.editFormError.classList.add("hidden");
  }

  function handleEditFormSubmit(event) {
    event.preventDefault();
    clearEditFormError();

    const task = state.tasks.find((item) => item.id === state.editingTaskId);
    if (!task) {
      showEditFormError("Task yang akan diedit tidak ditemukan. Tutup dialog dan coba lagi.");
      return;
    }

    const title = dom.editTitleInput.value.trim();
    const description = dom.editDescriptionInput.value.trim();
    const startDate = dom.editStartDateInput.value;
    const dueDate = dom.editDueDateInput.value;
    const priority = dom.editPrioritySelect.value;

    if (!title) {
      showEditFormError("Judul kegiatan wajib diisi.");
      dom.editTitleInput.focus();
      return;
    }

    const scheduleError = validateSchedule(startDate, dueDate, new Date());
    if (scheduleError) {
      showEditFormError(scheduleError.message);
      if (scheduleError.field === "due") dom.editDueDateInput.focus();
      else dom.editStartDateInput.focus();
      return;
    }

    state.tasks = state.tasks.map((item) =>
      item.id === task.id
        ? { ...item, title, description, startDate, dueDate, priority }
        : item
    );
    saveTasks();
    state.editingTaskId = null;
    dom.editTaskDialog.close();
    renderAll();
  }

  function toggleTaskCompleted(taskId) {
    state.tasks = state.tasks.map((task) =>
      task.id === taskId ? { ...task, completed: !task.completed } : task
    );
    saveTasks();
    renderAll();
  }

  function deleteTask(taskId) {
    if (state.editingTaskId === taskId) {
      state.editingTaskId = null;
      dom.editTaskDialog.close();
    }
    state.tasks = state.tasks.filter((task) => task.id !== taskId);
    pendingDeleteTaskId = null;
    saveTasks();
    renderAll();
  }

  function requestDeleteTask(taskId) {
    const task = state.tasks.find((item) => item.id === taskId);
    if (!task) return;
    pendingDeleteTaskId = taskId;
    dom.deleteConfirmDialog.showModal();
  }

  function getFilteredTasks() {
    return state.tasks.filter((task) => {
      if (state.filters.status === "active" && task.completed) return false;
      if (state.filters.status === "completed" && !task.completed) return false;
      if (state.filters.priority !== "all" && task.priority !== state.filters.priority) return false;
      if (state.filters.selectedDate && !isTaskOnDate(task, state.filters.selectedDate)) return false;
      return true;
    });
  }

  function setStatusFilter(status) {
    state.filters.status = status;
    renderFilterControls();
    renderTasks();
  }

  function setDateFilter(dateStr) {
    state.filters.selectedDate = state.filters.selectedDate === dateStr ? null : dateStr;
    renderCalendar();
    renderDateFilterUI();
    renderTasks();
  }

  function resetDateFilter() {
    state.filters.selectedDate = null;
    renderCalendar();
    renderDateFilterUI();
    renderTasks();
  }

  function syncCustomSelectPicker(select) {
    const picker = select.closest(".priority-picker");
    const value = picker.querySelector(".priority-filter-value");
    const menu = picker.querySelector(".priority-filter-menu");
    const selectedOption = select.options[select.selectedIndex];
    const prefix = picker.dataset.priorityPrefix;

    value.textContent = prefix
      ? `${prefix}: ${selectedOption.textContent.trim()}`
      : selectedOption.textContent.trim();
    menu.querySelectorAll("[data-priority-value]").forEach((option) => {
      const isSelected = option.dataset.priorityValue === select.value;
      option.setAttribute("aria-selected", String(isSelected));
      option.tabIndex = isSelected ? 0 : -1;
    });
  }

  function bindCustomSelectPicker(select) {
    const picker = select.closest(".priority-picker");
    const trigger = picker.querySelector(".priority-filter-trigger");
    const menu = picker.querySelector(".priority-filter-menu");
    const options = Array.from(menu.querySelectorAll("[data-priority-value]"));

    const setOpen = (isOpen, focusSelected = false) => {
      menu.hidden = !isOpen;
      trigger.setAttribute("aria-expanded", String(isOpen));
      if (isOpen && focusSelected) {
        const selectedOption = menu.querySelector('[aria-selected="true"]');
        if (selectedOption) selectedOption.focus();
      }
    };

    select.addEventListener("change", () => syncCustomSelectPicker(select));
    trigger.addEventListener("click", () => {
      const isOpen = trigger.getAttribute("aria-expanded") === "true";
      setOpen(!isOpen, !isOpen);
    });
    trigger.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        setOpen(true, true);
      }
    });

    options.forEach((option, index) => {
      option.addEventListener("click", () => {
        select.value = option.dataset.priorityValue;
        select.dispatchEvent(new Event("change", { bubbles: true }));
        setOpen(false);
        trigger.focus();
      });
      option.addEventListener("keydown", (event) => {
        let nextIndex = index;
        if (event.key === "ArrowDown") nextIndex = (index + 1) % options.length;
        else if (event.key === "ArrowUp") nextIndex = (index - 1 + options.length) % options.length;
        else if (event.key === "Home") nextIndex = 0;
        else if (event.key === "End") nextIndex = options.length - 1;
        else if (event.key === "Escape") {
          event.preventDefault();
          setOpen(false);
          trigger.focus();
          return;
        } else {
          return;
        }
        event.preventDefault();
        options[nextIndex].focus();
      });
    });

    document.addEventListener("click", (event) => {
      if (!picker.contains(event.target)) setOpen(false);
    });
    syncCustomSelectPicker(select);
  }

  function renderFilterControls() {
    dom.statusFilterBtns.forEach((btn) => {
      const isActive = btn.dataset.statusFilter === state.filters.status;
      btn.setAttribute("aria-selected", String(isActive));
      btn.tabIndex = isActive ? 0 : -1;
    });
    syncCustomSelectPicker(dom.priorityFilter);
  }

  function renderDateFilterUI() {
    const selectedDate = state.filters.selectedDate;
    const formatted = formatReadableDate(selectedDate || getTodayKey());
    dom.selectedDateLabel.textContent = formatted;
    dom.calendarFilterBanner.classList.remove("hidden");
    dom.resetDateFilterBtn.classList.toggle("hidden", !selectedDate);

    if (selectedDate) {
      dom.toolbarDateText.textContent = formatted;
      dom.toolbarDateInfo.classList.remove("hidden");
      dom.toolbarDateInfo.classList.add("flex");
    } else {
      dom.toolbarDateInfo.classList.add("hidden");
      dom.toolbarDateInfo.classList.remove("flex");
    }
  }

  function renderCalendar() {
    const { currentYear, currentMonth } = state.calendar;
    dom.calendarMonthLabel.textContent = `${MONTH_NAMES[currentMonth]} ${currentYear}`;

    const firstDayIndex = new Date(currentYear, currentMonth, 1).getDay();
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const todayKey = getTodayKey();

    dom.calendarGrid.innerHTML = "";

    for (let i = 0; i < firstDayIndex; i += 1) {
      const spacer = document.createElement("div");
      spacer.className = "h-10";
      spacer.setAttribute("aria-hidden", "true");
      dom.calendarGrid.appendChild(spacer);
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateStr = formatDateKey(currentYear, currentMonth, day);
      const isToday = dateStr === todayKey;
      const isPastDate = dateStr < todayKey;
      const isSelected = state.filters.selectedDate === dateStr;
      const hasTask = hasAnyTaskOnDate(dateStr);

      const button = document.createElement("button");
      button.type = "button";
      button.dataset.date = dateStr;
      button.setAttribute("aria-label", formatReadableDate(dateStr));
      button.disabled = isPastDate;
      if (isPastDate) button.setAttribute("aria-disabled", "true");

      button.className = "btn calendar-day";
      button.setAttribute("aria-selected", String(isSelected));
      if (isToday) button.setAttribute("aria-current", "date");
      if (isToday) button.classList.add("today");

      const numSpan = document.createElement("span");
      numSpan.textContent = String(day);
      numSpan.className = "leading-none";
      button.appendChild(numSpan);

      const dot = document.createElement("span");
      if (hasTask) {
        dot.className = `calendar-dot ${isSelected ? "bg-white" : "bg-zinc-900"}`;
      } else {
        dot.className = "calendar-dot bg-transparent";
      }
      button.appendChild(dot);

      if (!isPastDate) {
        button.addEventListener("click", () => setDateFilter(dateStr));
      }
      dom.calendarGrid.appendChild(button);
    }
    renderIcons();
  }

  function createTaskElement(task) {
    const li = document.createElement("li");
    li.dataset.taskId = task.id;
    li.draggable = true;
    li.className = "card task-item rounded-2xl border border-white/75 p-4 px-5 shadow-[0_8px_30px_rgb(15,23,42,0.04)] transition-all";

    const priorityMeta = PRIORITY_META[task.priority] || PRIORITY_META.medium;
    const isOverdue = isTaskOverdue(task);

    const row = document.createElement("div");
    row.className = "task-card-layout";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(task.completed);
    checkbox.className = "task-checkbox mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md";
    checkbox.setAttribute("aria-label", `Tandai "${task.title}" sebagai selesai`);
    checkbox.addEventListener("change", () => toggleTaskCompleted(task.id));

    const content = document.createElement("div");
    content.className = "task-card-content";

    const topLine = document.createElement("div");
    topLine.className = "task-card-heading";

    const title = document.createElement("h3");
    title.textContent = task.title;
    title.className = `text-sm font-semibold break-words ${
      task.completed ? "line-through text-zinc-400" : "text-zinc-950"
    }`;

    const badge = document.createElement("span");
    badge.textContent = priorityMeta.label;
    badge.className = `badge rounded-md border px-2 py-1 text-xs font-medium ${priorityMeta.badgeClass}`;

    topLine.appendChild(title);
    const badgeGroup = document.createElement("div");
    badgeGroup.className = "task-card-badges";
    badgeGroup.appendChild(badge);
    const overdueBadge = document.createElement("span");
    overdueBadge.dataset.overdueBadge = "true";
    overdueBadge.className = `badge rounded-md border border-red-200 bg-red-50 px-2 py-1 text-xs font-medium text-red-700 ${isOverdue ? "" : "hidden"}`;
    overdueBadge.textContent = "Overdue";
    badgeGroup.appendChild(overdueBadge);
    if (task.completed) {
      const completedBadge = document.createElement("span");
      completedBadge.className = "badge rounded-md border border-zinc-200 bg-zinc-100 px-2 py-1 text-xs font-medium text-zinc-600";
      completedBadge.textContent = "Selesai";
      badgeGroup.appendChild(completedBadge);
    }
    content.appendChild(topLine);

    if (task.description) {
      const desc = document.createElement("p");
      desc.textContent = task.description;
      desc.className = `task-card-description mt-1 text-xs leading-relaxed break-words ${
        task.completed ? "line-through text-zinc-400" : "text-zinc-600"
      }`;
      content.appendChild(desc);
    }

    const dateInfo = document.createElement("div");
    dateInfo.className = "task-card-meta";
    const dateLabels = [];
    if (task.startDate) {
      dateLabels.push(`Mulai: ${formatTaskCardDateTime(task.startDate)}`);
    }

    if (task.dueDate) {
      dateLabels.push(`Tenggat: ${formatTaskCardDateTime(task.dueDate, true)}`);
      dateInfo.dataset.dueDateBadge = "true";
    }

    dateInfo.textContent = dateLabels.length ? dateLabels.join(" • ") : "Tanpa jadwal tanggal";

    const actions = document.createElement("div");
    actions.className = "task-card-actions";
    actions.appendChild(badgeGroup);

    const actionButtons = document.createElement("div");
    actionButtons.className = "task-action-buttons";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "btn";
    editBtn.dataset.variant = "ghost";
    editBtn.dataset.size = "sm";
    editBtn.innerHTML = '<i data-lucide="pencil" aria-hidden="true"></i><span>Edit</span>';
    editBtn.addEventListener("click", () => startEditTask(task.id));

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "btn";
    deleteBtn.dataset.variant = "destructive";
    deleteBtn.dataset.size = "sm";
    deleteBtn.innerHTML = '<i data-lucide="trash-2" aria-hidden="true"></i><span>Hapus</span>';
    deleteBtn.addEventListener("click", () => requestDeleteTask(task.id));

    actionButtons.appendChild(editBtn);
    actionButtons.appendChild(deleteBtn);
    actions.appendChild(actionButtons);
    content.appendChild(dateInfo);

    const timing = getTaskTimingInfo(task, Date.now());
    const timingInfo = document.createElement("p");
    timingInfo.className = `task-time-info flex min-w-0 items-center gap-1.5 text-xs ${timing.tone}`;
    timingInfo.dataset.taskId = task.id;
    timingInfo.setAttribute("aria-live", "off");
    timingInfo.setAttribute("aria-label", "Sisa waktu task");

    const timingText = document.createElement("span");
    timingText.className = "task-time-value";
    timingText.dataset.timeText = "true";
    timingText.textContent = formatTaskTimingText(timing);
    timingInfo.appendChild(timingText);
    content.appendChild(timingInfo);

    row.appendChild(checkbox);
    row.appendChild(content);
    row.appendChild(actions);
    li.appendChild(row);

    return li;
  }

  function renderTasks() {
    const filteredTasks = getFilteredTasks();
    dom.taskList.innerHTML = "";

    if (filteredTasks.length === 0) {
      dom.emptyState.classList.remove("hidden");

      if (state.tasks.length === 0) {
        dom.emptyStateTitle.textContent = "Belum ada task";
        dom.emptyStateSubtitle.textContent = "Gunakan tombol Tambah Task di bagian atas untuk membuat kegiatan baru.";
      } else if (state.filters.selectedDate) {
        dom.emptyStateTitle.textContent = "Tidak ada task pada tanggal ini";
        dom.emptyStateSubtitle.textContent = "Pilih tanggal lain di kalender atau klik Reset Filter Tanggal.";
      } else {
        dom.emptyStateTitle.textContent = "Tidak ada task yang sesuai filter";
        dom.emptyStateSubtitle.textContent = "Coba ubah filter status atau priority untuk melihat task lainnya.";
      }
      return;
    }

    dom.emptyState.classList.add("hidden");
    const fragment = document.createDocumentFragment();
    filteredTasks.forEach((task) => {
      fragment.appendChild(createTaskElement(task));
    });
    dom.taskList.appendChild(fragment);
    bindDragEvents();
    renderIcons();
  }

  function renderAll() {
    renderFilterControls();
    renderDateFilterUI();
    renderCalendar();
    renderTasks();
  }

  function exportTasks() {
    const data = {
      tasks: state.tasks,
      exportedAt: new Date().toISOString(),
      version: "1.0"
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `taskflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    showStatusDialog("Export berhasil", "File backup task berhasil diunduh.");
  }

  function importTasks(file) {
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target.result);
        
        // Validate structure
        if (!parsed || !Array.isArray(parsed.tasks)) {
          showStatusDialog("File tidak valid", "File JSON harus berisi array 'tasks'.");
          return;
        }
        
        // Basic validation for each task
        const validTasks = parsed.tasks.filter((task) => {
          return (
            task &&
            typeof task.id === "string" &&
            typeof task.title === "string" &&
            typeof task.completed === "boolean" &&
            ["low", "medium", "high"].includes(task.priority)
          );
        });
        
        const skippedCount = parsed.tasks.length - validTasks.length;
        
        // Merge with existing tasks (avoid duplicates by ID)
        const existingIds = new Set(state.tasks.map(t => t.id));
        const newTasks = validTasks.filter(t => !existingIds.has(t.id));
        
        if (newTasks.length > 0) {
          state.tasks = [...state.tasks, ...newTasks];
          saveTasks();
          renderAll();
          const skippedMessage = skippedCount > 0 ? ` ${skippedCount} task tidak valid dilewati.` : "";
          showStatusDialog("Import berhasil", `${newTasks.length} task baru berhasil diimpor.${skippedMessage}`);
        } else {
          const skippedMessage = skippedCount > 0 ? ` ${skippedCount} task tidak valid dilewati.` : "";
          showStatusDialog("Tidak ada task baru", `Semua task sudah ada atau tidak ada task valid untuk diimpor.${skippedMessage}`);
        }
      } catch (error) {
        console.error("Import error:", error);
        showStatusDialog("Import gagal", "File tidak dapat dibaca sebagai JSON yang valid.");
      }
    };
    reader.onerror = () => showStatusDialog("Import gagal", "File tidak dapat dibaca. Coba pilih file lain.");
    reader.readAsText(file);
  }

  let draggedItem = null;

  function handleDragStart(event) {
    draggedItem = event.currentTarget;
    if (draggedItem) {
      draggedItem.classList.add("dragging");
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", draggedItem.dataset.taskId || "");
    }
  }

  function handleDragOver(event) {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    
    const target = event.target.closest(".task-item");
    if (target && target !== draggedItem) {
      target.classList.add("drag-over");
    }
  }

  function handleDragLeave(event) {
    const target = event.target.closest(".task-item");
    if (target) {
      target.classList.remove("drag-over");
    }
  }

  function handleDrop(event) {
    event.preventDefault();
    
    const target = event.target.closest(".task-item");
    if (!draggedItem || !target || target === draggedItem) {
      if (draggedItem) draggedItem.classList.remove("dragging");
      document.querySelectorAll(".task-item.drag-over").forEach(el => el.classList.remove("drag-over"));
      return;
    }
    
    target.classList.remove("drag-over");
    if (draggedItem) draggedItem.classList.remove("dragging");
    
    const sourceId = draggedItem.dataset.taskId;
    const targetId = target.dataset.taskId;
    
    if (!sourceId || !targetId) return;
    
    const sourceIndex = state.tasks.findIndex(t => t.id === sourceId);
    let targetIndex = state.tasks.findIndex(t => t.id === targetId);
    
    if (sourceIndex === -1 || targetIndex === -1) return;
    
    const [removed] = state.tasks.splice(sourceIndex, 1);
    state.tasks.splice(targetIndex, 0, removed);
    
    saveTasks();
    renderTasks(); // Only re-render tasks, not full UI
  }

  function handleDragEnd(event) {
    if (draggedItem) {
      draggedItem.classList.remove("dragging");
      draggedItem = null;
    }
    document.querySelectorAll(".task-item.drag-over").forEach(el => el.classList.remove("drag-over"));
  }

  function bindDragEvents() {
    const taskItems = document.querySelectorAll(".task-item");
    taskItems.forEach(item => {
      item.addEventListener("dragstart", handleDragStart);
      item.addEventListener("dragover", handleDragOver);
      item.addEventListener("dragleave", handleDragLeave);
      item.addEventListener("drop", handleDrop);
      item.addEventListener("dragend", handleDragEnd);
    });
  }

  function bindEvents() {
    bindDateTimePicker(
      dom.startDateInput,
      dom.startDatePickerDate,
      dom.startDatePickerTime
    );
    bindDateTimePicker(
      dom.dueDateInput,
      dom.dueDatePickerDate,
      dom.dueDatePickerTime,
      true
    );
    bindDateTimePicker(
      dom.editStartDateInput,
      dom.editStartDatePickerDate,
      dom.editStartDatePickerTime
    );
    bindDateTimePicker(
      dom.editDueDateInput,
      dom.editDueDatePickerDate,
      dom.editDueDatePickerTime,
      true
    );
    bindCustomSelectPicker(dom.priorityFilter);
    bindCustomSelectPicker(dom.prioritySelect);
    bindCustomSelectPicker(dom.editPrioritySelect);

    dom.taskForm.addEventListener("submit", handleFormSubmit);
    dom.openNewTaskBtn.addEventListener("click", () => {
      resetNewTaskForm();
      dom.newTaskDialog.showModal();
      dom.titleInput.focus();
    });
    dom.cancelNewTaskBtn.addEventListener("click", () => dom.newTaskDialog.close());
    dom.editTaskForm.addEventListener("submit", handleEditFormSubmit);
    dom.cancelEditBtn.addEventListener("click", () => dom.editTaskDialog.close());
    dom.editTaskDialog.addEventListener("close", () => {
      state.editingTaskId = null;
      dom.editTaskForm.reset();
      syncDateTimePickerFromSource(
        dom.editStartDateInput,
        dom.editStartDatePickerDate,
        dom.editStartDatePickerTime
      );
      syncDateTimePickerFromSource(
        dom.editDueDateInput,
        dom.editDueDatePickerDate,
        dom.editDueDatePickerTime
      );
      syncCustomSelectPicker(dom.editPrioritySelect);
      clearEditFormError();
    });
    dom.confirmDeleteBtn.addEventListener("click", () => {
      if (pendingDeleteTaskId) deleteTask(pendingDeleteTaskId);
      dom.deleteConfirmDialog.close();
    });
    dom.deleteConfirmDialog.addEventListener("close", () => {
      pendingDeleteTaskId = null;
    });

    dom.statusFilterBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        setStatusFilter(btn.dataset.statusFilter);
      });
    });

    dom.priorityFilter.addEventListener("change", (event) => {
      state.filters.priority = event.target.value;
      renderTasks();
    });

    dom.prevMonthBtn.addEventListener("click", () => {
      state.calendar.currentMonth -= 1;
      if (state.calendar.currentMonth < 0) {
        state.calendar.currentMonth = 11;
        state.calendar.currentYear -= 1;
      }
      renderCalendar();
    });

    dom.nextMonthBtn.addEventListener("click", () => {
      state.calendar.currentMonth += 1;
      if (state.calendar.currentMonth > 11) {
        state.calendar.currentMonth = 0;
        state.calendar.currentYear += 1;
      }
      renderCalendar();
    });

    dom.todayBtn.addEventListener("click", () => {
      const now = new Date();
      state.calendar.currentYear = now.getFullYear();
      state.calendar.currentMonth = now.getMonth();
      renderCalendar();
    });

    dom.resetDateFilterBtn.addEventListener("click", resetDateFilter);
    dom.toolbarResetDateBtn.addEventListener("click", resetDateFilter);
    dom.exportJsonBtn.addEventListener("click", exportTasks);
    dom.importJsonBtn.addEventListener("click", () => dom.importFileInput.click());
    dom.importFileInput.addEventListener("change", (event) => {
      const file = event.target.files && event.target.files[0];
      if (file) {
        importTasks(file);
      }
      event.target.value = "";
    });
  }

  function init() {
    state.tasks = loadTasks();
    state.order = [];
    resetNewTaskForm();
    bindEvents();
    renderAll();
    startRealtimeUpdates();
  }

  init();
})();
