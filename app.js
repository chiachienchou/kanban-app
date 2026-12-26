(() => {
  "use strict";

  const STORAGE_KEY = "minimalist_todo_tasks";
  const STATUSES = ["todo", "process", "done"];
  const PRIORITY_ORDER = {
    high: 0,
    medium: 1,
    low: 2,
  };
  const PRIORITY_LABELS = {
    high: "High",
    medium: "Medium",
    low: "Low",
  };
  const CATEGORY_LABELS = {
    work: "工作",
    life: "生活",
  };
  const EMPTY_HINTS = {
    todo: "新增任務或拖曳至此",
    process: "將進行中的任務拖曳至此",
    done: "將已完成的任務拖曳至此",
  };

  let tasks = loadTasks();
  let activeFilter = "all";
  let draggedTaskId = null;

  const taskForm = document.getElementById("task-form");
  const taskInput = document.getElementById("task-input");
  const assigneeInput = document.getElementById("assignee-input");
  const pendingCount = document.getElementById("pending-count");
  const summaryText = document.getElementById("summary-text");
  const clearCompletedBtn = document.getElementById("clear-completed-btn");
  const filterTabs = Array.from(document.querySelectorAll(".filter-tab"));
  const countAll = document.getElementById("count-all");
  const countWork = document.getElementById("count-work");
  const countLife = document.getElementById("count-life");

  const columnLists = {
    todo: document.getElementById("column-todo"),
    process: document.getElementById("column-process"),
    done: document.getElementById("column-done"),
  };

  const columnCounts = {
    todo: document.getElementById("column-count-todo"),
    process: document.getElementById("column-count-process"),
    done: document.getElementById("column-count-done"),
  };

  function normalizeStatus(item) {
    if (STATUSES.includes(item.status)) {
      return item.status;
    }
    return item.completed ? "done" : "todo";
  }

  function normalizePriority(priority) {
    if (priority === "high" || priority === "medium" || priority === "low") {
      return priority;
    }
    return "medium";
  }

  function loadTasks() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (item) =>
            item &&
            typeof item.id === "string" &&
            typeof item.title === "string" &&
            (item.category === "work" || item.category === "life")
        )
        .map((item) => {
          const status = normalizeStatus(item);
          return {
            id: item.id,
            title: item.title,
            assignee: typeof item.assignee === "string" ? item.assignee : "",
            category: item.category,
            priority: normalizePriority(item.priority),
            status,
            completed: status === "done",
            createdAt: typeof item.createdAt === "number" ? item.createdAt : Date.now(),
          };
        });
    } catch {
      return [];
    }
  }

  function saveTasks() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch {
      // Ignore storage quota or private mode errors gracefully
    }
  }

  function createId() {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  }

  function addTask(title, category, assignee, priority) {
    const cleanTitle = title.trim();
    if (!cleanTitle) return false;

    const cleanCategory = category === "life" ? "life" : "work";
    const cleanAssignee = (assignee || "").trim();
    const cleanPriority = normalizePriority(priority);

    tasks.unshift({
      id: createId(),
      title: cleanTitle,
      assignee: cleanAssignee,
      category: cleanCategory,
      priority: cleanPriority,
      status: "todo",
      completed: false,
      createdAt: Date.now(),
    });

    saveTasks();
    render();
    return true;
  }

  function sortByPriority(list) {
    return [...list].sort((a, b) => {
      const diff = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
      if (diff !== 0) return diff;
      return b.createdAt - a.createdAt;
    });
  }

  function moveTask(id, nextStatus) {
    if (!STATUSES.includes(nextStatus)) return;
    const index = tasks.findIndex((task) => task.id === id);
    if (index === -1) return;

    const task = tasks[index];
    if (task.status === nextStatus) return;

    task.status = nextStatus;
    task.completed = nextStatus === "done";

    // Place moved card at the top of the destination column
    tasks.splice(index, 1);
    tasks.unshift(task);

    saveTasks();
    render();
  }

  function deleteTask(id) {
    tasks = tasks.filter((task) => task.id !== id);
    saveTasks();
    render();
  }

  function clearCompleted() {
    tasks = tasks.filter((task) => task.status !== "done");
    saveTasks();
    render();
  }

  function setFilter(filter) {
    if (filter !== "all" && filter !== "work" && filter !== "life") return;
    activeFilter = filter;
    render();
  }

  function getFilteredTasks() {
    if (activeFilter === "all") return tasks;
    return tasks.filter((task) => task.category === activeFilter);
  }

  function createTaskCard(task) {
    const li = document.createElement("li");
    li.className = `task-card priority-${task.priority}${task.status === "done" ? " is-done" : ""}`;
    li.dataset.id = task.id;
    li.draggable = true;

    li.addEventListener("dragstart", (event) => {
      draggedTaskId = task.id;
      li.classList.add("is-dragging");
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", task.id);
      }
    });

    li.addEventListener("dragend", () => {
      draggedTaskId = null;
      li.classList.remove("is-dragging");
      STATUSES.forEach((status) => {
        columnLists[status].classList.remove("is-drag-over");
      });
    });

    // Top row: title + delete button
    const topRow = document.createElement("div");
    topRow.className = "task-card-top";

    const titleEl = document.createElement("span");
    titleEl.className = "task-title";
    titleEl.textContent = task.title;

    const deleteBtn = document.createElement("button");
    deleteBtn.type = "button";
    deleteBtn.className = "delete-btn";
    deleteBtn.setAttribute("aria-label", `刪除「${task.title}」`);
    deleteBtn.textContent = "×";
    deleteBtn.addEventListener("click", (event) => {
      event.stopPropagation();
      deleteTask(task.id);
    });

    topRow.append(titleEl, deleteBtn);

    // Meta badges: priority + category + assignee
    const meta = document.createElement("div");
    meta.className = "task-meta";

    const priorityBadge = document.createElement("span");
    priorityBadge.className = `badge badge-priority-${task.priority}`;
    priorityBadge.textContent = PRIORITY_LABELS[task.priority];
    meta.appendChild(priorityBadge);

    const categoryBadge = document.createElement("span");
    categoryBadge.className = `badge badge-${task.category}`;
    categoryBadge.textContent = CATEGORY_LABELS[task.category];
    meta.appendChild(categoryBadge);

    if (task.assignee) {
      const assigneeBadge = document.createElement("span");
      assigneeBadge.className = "badge badge-assignee";
      assigneeBadge.textContent = `負責人：${task.assignee}`;
      meta.appendChild(assigneeBadge);
    }

    li.append(topRow, meta);
    return li;
  }

  function setupDropZones() {
    STATUSES.forEach((status) => {
      const list = columnLists[status];

      list.addEventListener("dragover", (event) => {
        event.preventDefault();
        if (event.dataTransfer) {
          event.dataTransfer.dropEffect = "move";
        }
        list.classList.add("is-drag-over");
      });

      list.addEventListener("dragleave", (event) => {
        if (!list.contains(event.relatedTarget)) {
          list.classList.remove("is-drag-over");
        }
      });

      list.addEventListener("drop", (event) => {
        event.preventDefault();
        list.classList.remove("is-drag-over");
        const transferredId = event.dataTransfer ? event.dataTransfer.getData("text/plain") : "";
        const targetId = draggedTaskId || transferredId;
        if (targetId) {
          moveTask(targetId, status);
        }
      });
    });
  }

  function render() {
    const visibleTasks = getFilteredTasks();
    const total = tasks.length;
    const workCount = tasks.filter((t) => t.category === "work").length;
    const lifeCount = tasks.filter((t) => t.category === "life").length;

    const totalTodo = tasks.filter((t) => t.status === "todo").length;
    const totalProcess = tasks.filter((t) => t.status === "process").length;
    const totalDone = tasks.filter((t) => t.status === "done").length;
    const unfinished = totalTodo + totalProcess;

    // Update global counters
    pendingCount.textContent = `${unfinished} 項未完成`;
    summaryText.textContent = `待處理 ${totalTodo} 項・進行中 ${totalProcess} 項・已完成 ${totalDone} 項`;
    countAll.textContent = String(total);
    countWork.textContent = String(workCount);
    countLife.textContent = String(lifeCount);
    clearCompletedBtn.hidden = totalDone === 0;

    // Update active filter tab
    filterTabs.forEach((tab) => {
      const isActive = tab.dataset.filter === activeFilter;
      tab.classList.toggle("is-active", isActive);
      tab.setAttribute("aria-pressed", String(isActive));
    });

    // Render each column sorted by priority (High -> Medium -> Low)
    STATUSES.forEach((status) => {
      const list = columnLists[status];
      const items = sortByPriority(visibleTasks.filter((t) => t.status === status));

      columnCounts[status].textContent = String(items.length);
      list.innerHTML = "";

      if (items.length === 0) {
        const empty = document.createElement("li");
        empty.className = "column-empty";
        empty.textContent = EMPTY_HINTS[status];
        list.appendChild(empty);
      } else {
        items.forEach((task) => {
          list.appendChild(createTaskCard(task));
        });
      }
    });
  }

  taskForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const selectedCategory = taskForm.querySelector('input[name="category"]:checked');
    const selectedPriority = taskForm.querySelector('input[name="priority"]:checked');
    const category = selectedCategory ? selectedCategory.value : "work";
    const priority = selectedPriority ? selectedPriority.value : "medium";

    const added = addTask(taskInput.value, category, assigneeInput.value, priority);
    if (!added) {
      taskInput.focus();
      return;
    }

    taskInput.value = "";
    assigneeInput.value = "";
    const defaultPriority = taskForm.querySelector('input[name="priority"][value="medium"]');
    if (defaultPriority) defaultPriority.checked = true;
    taskInput.focus();
  });

  filterTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      setFilter(tab.dataset.filter);
    });
  });

  clearCompletedBtn.addEventListener("click", clearCompleted);

  setupDropZones();
  render();
})();
