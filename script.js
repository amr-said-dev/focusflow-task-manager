(() => {
  "use strict";

  const STORAGE_KEY = "focusflow_tasks_v1";
  const THEME_KEY = "focusflow_theme_v1";
  const $ = (selector) => document.querySelector(selector);

  const elements = {
    taskList: $("#taskList"), emptyState: $("#emptyState"), modal: $("#modalBackdrop"),
    form: $("#taskForm"), title: $("#taskTitle"), description: $("#taskDescription"),
    category: $("#taskCategory"), priority: $("#taskPriority"), dueDate: $("#taskDueDate"),
    search: $("#searchInput"), sort: $("#sortSelect"), toast: $("#toast")
  };

  let tasks = loadTasks();
  let activeFilter = "all";
  let activeCategory = "all";
  let editingId = null;
  let toastTimer = null;

  function loadTasks() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(saved) ? saved.filter(isValidTask) : [];
    } catch (error) {
      console.warn("Could not read saved tasks:", error);
      return [];
    }
  }

  function isValidTask(task) {
    return task && typeof task.id === "string" &&
      typeof task.title === "string" && typeof task.completed === "boolean";
  }

  function saveTasks() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch (error) {
      showToast("Couldn't save changes. Check your browser storage.");
      console.error("Could not save tasks:", error);
    }
  }

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  function todayString() {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function formatDate(dateString) {
    if (!dateString) return "";
    const date = new Date(`${dateString}T00:00:00`);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }

  function showToast(message) {
    elements.toast.textContent = message;
    elements.toast.classList.add("show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => elements.toast.classList.remove("show"), 2400);
  }

  function getFilteredTasks() {
    const query = elements.search.value.trim().toLowerCase();
    let result = tasks.filter((task) => {
      const matchesSearch = !query ||
        task.title.toLowerCase().includes(query) ||
        (task.description || "").toLowerCase().includes(query);
      const matchesCategory = activeCategory === "all" || task.category === activeCategory;
      let matchesView = true;
      if (activeFilter === "today") matchesView = task.dueDate === todayString() && !task.completed;
      if (activeFilter === "upcoming") matchesView = !!task.dueDate && task.dueDate > todayString() && !task.completed;
      if (activeFilter === "completed") matchesView = task.completed;
      return matchesSearch && matchesCategory && matchesView;
    });

    if (elements.sort.value === "due") {
      result.sort((a, b) => (a.dueDate || "9999-99-99").localeCompare(b.dueDate || "9999-99-99"));
    } else if (elements.sort.value === "priority") {
      const order = { High: 0, Medium: 1, Low: 2 };
      result.sort((a, b) => order[a.priority] - order[b.priority]);
    } else {
      result.sort((a, b) => b.createdAt - a.createdAt);
    }
    return result;
  }

  function renderTasks() {
    const visibleTasks = getFilteredTasks();
    elements.taskList.innerHTML = visibleTasks.map((task) => {
      const dueIsOver = task.dueDate && task.dueDate < todayString() && !task.completed;
      const categoryClass = task.category === "Personal" ? "category-personal" :
        task.category === "Study" ? "category-study" :
        task.category === "Other" ? "category-other" : "";
      const priorityClass = task.priority === "High" ? "priority-high" :
        task.priority === "Low" ? "priority-low" : "";
      const dueMarkup = task.dueDate
        ? `<span class="due-date ${dueIsOver ? "overdue" : ""}">◷ ${dueIsOver ? "Overdue · " : ""}${escapeHTML(formatDate(task.dueDate))}</span>`
        : "";
      return `
        <article class="task-row ${task.completed ? "is-completed" : ""}" data-id="${escapeHTML(task.id)}">
          <button class="check-button ${task.completed ? "checked" : ""}" data-action="toggle" aria-label="${task.completed ? "Mark as incomplete" : "Mark as completed"}">${task.completed ? "✓" : ""}</button>
          <div class="task-main">
            <h3 class="task-title">${escapeHTML(task.title)}</h3>
            ${task.description ? `<p class="task-description">${escapeHTML(task.description)}</p>` : ""}
            <div class="task-meta">
              <span class="category-tag ${categoryClass}">${escapeHTML(task.category || "Other")}</span>
              <span class="priority-tag ${priorityClass}">${escapeHTML(task.priority || "Medium")} priority</span>
              ${dueMarkup}
            </div>
          </div>
          <div class="task-actions">
            <button class="task-action" data-action="edit" aria-label="Edit task" title="Edit">✎</button>
            <button class="task-action delete" data-action="delete" aria-label="Delete task" title="Delete">⌫</button>
          </div>
        </article>`;
    }).join("");

    elements.emptyState.hidden = visibleTasks.length > 0;
    elements.taskList.hidden = visibleTasks.length === 0;
    $("#visibleCount").textContent = visibleTasks.length;
    updateStats();
  }

  function updateStats() {
    const total = tasks.length;
    const completed = tasks.filter((task) => task.completed).length;
    const progress = total - completed;
    const rate = total ? Math.round((completed / total) * 100) : 0;
    $("#totalStat").textContent = total;
    $("#progressStat").textContent = progress;
    $("#completedStat").textContent = completed;
    $("#rateStat").textContent = `${rate}%`;
    $("#rateBar").style.width = `${rate}%`;
    $("#allCount").textContent = total;
    $("#todayCount").textContent = tasks.filter((task) => task.dueDate === todayString() && !task.completed).length;
    $("#chipAll").textContent = total;
    $("#tipProgress").textContent = `${rate}% completed`;
    $(".tip-progress span").style.width = `${rate}%`;
  }

  function setActiveFilter(filter) {
    activeFilter = filter;
    document.querySelectorAll(".nav-item").forEach((button) => {
      button.classList.toggle("active", button.dataset.filter === filter);
    });
    const labels = { all: "All tasks", today: "Today", upcoming: "Upcoming", completed: "Completed" };
    $("#breadcrumbTitle").textContent = labels[filter];
    $("#listHeading").childNodes[0].textContent = filter === "all" ? "My tasks " : `${labels[filter]} `;
    renderTasks();
  }

  function openModal(task = null) {
    editingId = task ? task.id : null;
    elements.form.reset();
    $("#modalTitle").textContent = task ? "Edit task" : "Create a task";
    $("#saveTaskButton").textContent = task ? "Save changes" : "Create task";
    if (task) {
      elements.title.value = task.title;
      elements.description.value = task.description || "";
      elements.category.value = task.category || "Other";
      elements.priority.value = task.priority || "Medium";
      elements.dueDate.value = task.dueDate || "";
    }
    elements.modal.hidden = false;
    document.body.style.overflow = "hidden";
    window.setTimeout(() => elements.title.focus(), 30);
  }

  function closeModal() {
    elements.modal.hidden = true;
    document.body.style.overflow = "";
    editingId = null;
    elements.form.reset();
  }

  function handleFormSubmit(event) {
    event.preventDefault();
    const title = elements.title.value.trim();
    if (!title) {
      elements.title.focus();
      showToast("Please enter a task name.");
      return;
    }
    const data = {
      title,
      description: elements.description.value.trim(),
      category: elements.category.value,
      priority: elements.priority.value,
      dueDate: elements.dueDate.value
    };
    if (editingId) {
      tasks = tasks.map((task) => task.id === editingId ? { ...task, ...data } : task);
      showToast("Task updated successfully.");
    } else {
      tasks.unshift({
        id: (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        ...data, completed: false, createdAt: Date.now()
      });
      showToast("New task added.");
    }
    saveTasks();
    closeModal();
    renderTasks();
  }

  elements.taskList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const row = button.closest(".task-row");
    if (!row) return;
    const task = tasks.find((item) => item.id === row.dataset.id);
    if (!task) return;

    if (button.dataset.action === "toggle") {
      task.completed = !task.completed;
      saveTasks();
      renderTasks();
      showToast(task.completed ? "Nice work! Task completed." : "Task moved back to in progress.");
    } else if (button.dataset.action === "edit") {
      openModal(task);
    } else if (button.dataset.action === "delete") {
      if (window.confirm(`Delete "${task.title}"? This can't be undone.`)) {
        tasks = tasks.filter((item) => item.id !== task.id);
        saveTasks();
        renderTasks();
        showToast("Task deleted.");
      }
    }
  });

  document.querySelectorAll(".nav-item").forEach((button) => {
    button.addEventListener("click", () => setActiveFilter(button.dataset.filter));
  });

  $("#categoryFilters").addEventListener("click", (event) => {
    const chip = event.target.closest("[data-category]");
    if (!chip) return;
    activeCategory = chip.dataset.category;
    document.querySelectorAll(".chip").forEach((item) => item.classList.toggle("active", item === chip));
    renderTasks();
  });

  $("#openAddModal").addEventListener("click", () => openModal());
  $("#emptyAddButton").addEventListener("click", () => openModal());
  $("#closeModal").addEventListener("click", closeModal);
  $("#cancelModal").addEventListener("click", closeModal);
  elements.modal.addEventListener("click", (event) => {
    if (event.target === elements.modal) closeModal();
  });
  elements.form.addEventListener("submit", handleFormSubmit);
  elements.search.addEventListener("input", renderTasks);
  elements.sort.addEventListener("change", renderTasks);

  $("#clearCompleted").addEventListener("click", () => {
    const completedCount = tasks.filter((task) => task.completed).length;
    if (!completedCount) {
      showToast("There are no completed tasks to clear.");
      return;
    }
    if (window.confirm(`Delete all ${completedCount} completed task(s)?`)) {
      tasks = tasks.filter((task) => !task.completed);
      saveTasks();
      renderTasks();
      showToast("Completed tasks cleared.");
    }
  });

  function applyTheme(theme) {
    document.body.classList.toggle("dark", theme === "dark");
    $("#themeToggle").textContent = theme === "dark" ? "☀" : "☾";
    $("#themeToggle").title = theme === "dark" ? "Switch to light theme" : "Switch to dark theme";
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.content = theme === "dark" ? "#171824" : "#f5f6fa";
  }

  const savedTheme = localStorage.getItem(THEME_KEY);
  applyTheme(savedTheme === "dark" ? "dark" : "light");
  $("#themeToggle").addEventListener("click", () => {
    const nextTheme = document.body.classList.contains("dark") ? "light" : "dark";
    applyTheme(nextTheme);
    try { localStorage.setItem(THEME_KEY, nextTheme); } catch (error) { console.warn(error); }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !elements.modal.hidden) closeModal();
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      elements.search.focus();
    }
  });

  $("#currentDate").textContent = new Date().toLocaleDateString(undefined, {
    weekday: "long", month: "long", day: "numeric", year: "numeric"
  }).toUpperCase();

  renderTasks();
})(); 
