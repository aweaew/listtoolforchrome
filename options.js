document.addEventListener("DOMContentLoaded", () => {
  // --- 1. 获取所有 UI 元素 ---
  const listContainer = document.getElementById("list-container");
  const addNewListBtn = document.getElementById("add-new-list-btn");

  const welcomeMessage = document.getElementById("welcome-message");
  const formContainer = document.getElementById("form-container");
  const formTitle = document.getElementById("form-title");

  const newListName = document.getElementById("newListName");
  const pasteArea = document.getElementById("pasteArea");
  const fileInput = document.getElementById("fileInput");
  const maxItemsInput = document.getElementById("maxItems");
  const listMenuCountInput = document.getElementById("listMenuCount");

  const excelOptions = document.getElementById("excelOptions");
  const headerRowIndexInput = document.getElementById("headerRowIndex");
  const columnSelectionArea = document.getElementById("columnSelectionArea");

  const columnControls = document.getElementById("column-controls");
  const columnItemsList = document.getElementById("column-items-list");

  const insertColumnSelect = document.getElementById("insertColumnSelect"); // **** [新] ****

  const saveListBtn = document.getElementById("saveListBtn");
  const deleteListBtn = document.getElementById("deleteListBtn");
  const status = document.getElementById("status");

  let currentStorage = null;
  let editMode = false;
  let editingListID = null;
  let currentWorkbook = null;

  // --- 2. 核心功能：加载与渲染 ---

  function loadPopupData() {
    // ... (此函数保持不变) ...
    chrome.storage.local.get(["allData"], (result) => {
      if (chrome.runtime.lastError) {
        showStatus("❌ 无法读取存储", true);
        return;
      }
      if (!result.allData || !result.allData.savedLists) {
        const defaultListID = "default-" + Date.now();
        currentStorage = {
          activeListID: defaultListID,
          savedLists: {
            [defaultListID]: { id: defaultListID, name: "默认列表", phrases: [], menuCount: 10, maxItems: 100 }
          }
        };
        chrome.storage.local.set({ allData: currentStorage }, () => {
          populateListSidebar(currentStorage);
        });
      } else {
        currentStorage = result.allData;
        populateListSidebar(currentStorage);
      }
      const askNameCheckbox = document.getElementById("askNameBeforeCapture");
      if (currentStorage.askNameBeforeCapture) {
        askNameCheckbox.checked = true;
      } else {
        askNameCheckbox.checked = false;
      }
      if (!currentStorage.activeListID || !currentStorage.savedLists[currentStorage.activeListID]) {
        if (Object.keys(currentStorage.savedLists).length > 0) {
          currentStorage.activeListID = Object.keys(currentStorage.savedLists)[0];
          chrome.storage.local.set({ allData: currentStorage });
        }
      }

      showWelcomeMessage();
    });
  }

  // (新) 填充左侧列表
  function populateListSidebar(storageData) {
    // ... (此函数保持不变) ...
    listContainer.innerHTML = "";
    for (const listID in storageData.savedLists) {
      const list = storageData.savedLists[listID];
      const itemDiv = document.createElement("div");
      itemDiv.className = "list-item";
      itemDiv.textContent = list.name;
      itemDiv.dataset.listId = list.id;

      if (list.id === storageData.activeListID) {
        itemDiv.classList.add("active");
      }

      itemDiv.addEventListener("click", () => {
        setActiveList(list.id);
        showFormForEdit(list.id);
      });

      listContainer.appendChild(itemDiv);
    }
  }

  // --- 3. 核心功能：表单状态切换 ---

  function showWelcomeMessage() {
    // ... (此函数保持不变) ...
    formContainer.style.display = "none";
    welcomeMessage.style.display = "flex";
  }

  // (新) 点击 "添加新列表"
  addNewListBtn.addEventListener("click", () => {
    // ... (此函数保持不变) ...
    editMode = false;
    editingListID = null;
    currentWorkbook = null;

    listContainer.querySelectorAll('.list-item').forEach(el => el.classList.remove('active'));

    welcomeMessage.style.display = "none";
    formContainer.style.display = "block";

    formTitle.textContent = "＋ 添加新列表";
    saveListBtn.textContent = "💾 保存新列表";
    deleteListBtn.style.display = "none";

    newListName.value = "New List " + new Date().toLocaleString();
    pasteArea.value = "";
    fileInput.value = null;
    maxItemsInput.value = "100";
    listMenuCountInput.value = "10";
    excelOptions.style.display = "none";
  });

  // (新) 点击一个已存在的列表项
  function showFormForEdit(listID) {
    // ... (此函数保持不变) ...
    editMode = true;
    editingListID = listID;
    currentWorkbook = null;

    const listToEdit = currentStorage.savedLists[listID];
    if (!listToEdit) return;

    listContainer.querySelectorAll('.list-item').forEach(el => {
      el.classList.toggle('active', el.dataset.listId === listID);
    });

    welcomeMessage.style.display = "none";
    formContainer.style.display = "block";

    formTitle.textContent = `✏️ 编辑: ${listToEdit.name}`;
    saveListBtn.textContent = "💾 保存更改";
    deleteListBtn.style.display = "block";

    newListName.value = listToEdit.name;
    pasteArea.value = listToEdit.phrases.map(p => p.value).join("\n");
    fileInput.value = null;
    maxItemsInput.value = listToEdit.maxItems || 100;
    listMenuCountInput.value = listToEdit.menuCount || 10;
    excelOptions.style.display = "none";
  }

  // (新) 设置激活列表 (用于右键菜单)
  function setActiveList(listID) {
    // ... (此函数保持不变) ...
    if (currentStorage.activeListID === listID) return;

    currentStorage.activeListID = listID;
    chrome.storage.local.set({ allData: currentStorage }, () => {
      if (chrome.runtime.lastError) {
        showStatus("❌ 切换失败", true);
      } else {
        showStatus("✅ 已激活列表: " + currentStorage.savedLists[listID].name, false);
        populateListSidebar(currentStorage);
      }
    });
  }

  // --- 4. 按钮事件监听器 ---

  // (已重构) 保存 "新" 或 "更新" 列表
  saveListBtn.addEventListener("click", () => {
    // ... (此函数已更新) ...
    const listName = newListName.value.trim();
    if (listName === "") {
      showStatus("⚠️ 必须填写列表名称", true);
      return;
    }

    const maxItems = parseInt(maxItemsInput.value, 10);
    const menuCount = parseInt(listMenuCountInput.value, 10) || 10;
    const askName = document.getElementById("askNameBeforeCapture").checked;
    currentStorage.askNameBeforeCapture = askName;
    const pastedText = pasteArea.value.trim();
    const file = fileInput.files[0];

    let phrasesPromise;

    const oldPastedText = (editMode && editingListID) ? currentStorage.savedLists[editingListID].phrases.map(p => p.value).join("\n") : "";
    const pasteChanged = (pastedText !== "" && pastedText !== oldPastedText);

    if (pasteChanged) {
      phrasesPromise = Promise.resolve(parseTxt(pastedText, maxItems));
    } else if (file) {
      const headerRow = parseInt(headerRowIndexInput.value, 10);
      const selectedColumns = [];
      document.querySelectorAll('#column-items-list .column-checkbox:checked').forEach(cb => {
        selectedColumns.push(parseInt(cb.value, 10));
      });

      // **** [新] **** 读取要插入的列
      const insertColumnIndex = parseInt(insertColumnSelect.value, 10);

      if (currentWorkbook && selectedColumns.length === 0) {
        showStatus("⚠️ 请至少选择一个 Excel 列", true);
        return;
      }
      if (currentWorkbook && isNaN(insertColumnIndex)) {
        showStatus("⚠️ 请选择一个要插入的列", true);
        return;
      }

      phrasesPromise = new Promise((resolve, reject) => {
        try {
          let phrases = [];
          if (file.name.endsWith(".txt")) {
            const reader = new FileReader();
            reader.onload = (e) => {
              phrases = parseTxt(e.target.result, maxItems);
              resolve(phrases);
            };
            reader.readAsText(file);
          } else if (currentWorkbook) {
            // **** [新] ****
            phrases = parseExcel_v4(currentWorkbook, maxItems, selectedColumns, headerRow, insertColumnIndex);
            resolve(phrases);
          } else {
            reject(new Error("未找到缓存的 Excel 文件"));
          }
        } catch (err) {
          reject(err);
        }
      });
    } else if (editMode && editingListID) {
      phrasesPromise = Promise.resolve(currentStorage.savedLists[editingListID].phrases);
    } else {
      showStatus("⚠️ 请粘贴文本或选择文件", true);
      return;
    }

    // 处理短语
    phrasesPromise
      .then(phrases => {
        // ... (此函数已更新) ...
        let listID;
        let action;

        if (editMode && editingListID) {
          listID = editingListID;
          currentStorage.savedLists[listID].name = listName;
          currentStorage.savedLists[listID].phrases = phrases;
          currentStorage.savedLists[listID].menuCount = menuCount;
          currentStorage.savedLists[listID].maxItems = maxItems;
          action = "更新";
        } else {
          listID = "list-" + Date.now();
          currentStorage.savedLists[listID] = {
            id: listID,
            name: listName,
            phrases: phrases,
            menuCount: menuCount,
            maxItems: maxItems
          };
          action = "保存";
        }

        currentStorage.activeListID = listID;

        chrome.storage.local.set({ allData: currentStorage }, () => {
          showStatus(`✅ 成功${action}列表 "${listName}"`, false);
          populateListSidebar(currentStorage);
          showFormForEdit(listID);
        });
      })
      .catch(err => {
        console.error("保存时出错:", err);
        showStatus("❌ 处理短语时出错", true);
      });
  });

  // (新) 删除按钮
  deleteListBtn.addEventListener("click", () => {
    // ... (此函数保持不变) ...
    if (!editMode || !editingListID) return;
    const listName = currentStorage.savedLists[editingListID].name;

    if (Object.keys(currentStorage.savedLists).length <= 1) {
      showStatus("⚠️ 无法删除最后一个列表", true);
      return;
    }

    if (confirm(`确定要删除列表 "${listName}" 吗？`)) {
      delete currentStorage.savedLists[editingListID];
      currentStorage.activeListID = Object.keys(currentStorage.savedLists)[0];

      chrome.storage.local.set({ allData: currentStorage }, () => {
        showStatus(`✅ 已删除 "${listName}"`, false);
        populateListSidebar(currentStorage);
        showWelcomeMessage();
      });
    }
  });


  // --- 5. 辅助函数 (Excel 解析) ---

  // 当用户选择文件时
  fileInput.addEventListener("change", (evt) => {
    // ... (此函数保持不变) ...
    const file = evt.target.files[0];
    currentWorkbook = null;

    if (!file) {
      excelOptions.style.display = "none";
      return;
    }
    if (!file.name.endsWith(".xlsx") && !file.name.endsWith(".xls")) {
      excelOptions.style.display = "none";
      return;
    }

    excelOptions.style.display = "block";
    headerRowIndexInput.value = "1";

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = e.target.result;
        currentWorkbook = XLSX.read(data, { type: 'buffer' });
        renderColumnCheckboxes(); // 渲染第一行
      } catch (err) {
        showStatus("❌ 解析Excel文件失败", true);
        excelOptions.style.display = "none";
      }
    };
    reader.onerror = () => showStatus("❌ 读取文件失败", true);
    reader.readAsArrayBuffer(file);
  });

  // 当 "表头行" 数字变化时
  headerRowIndexInput.addEventListener("change", () => {
    // ... (此函数保持不变) ...
    if (currentWorkbook) {
      renderColumnCheckboxes(); // 使用缓存的 Workbook 重新渲染
    }
  });

  // **** [已重构] **** 动态渲染复选框 (修复了A1为空的问题)
  function renderColumnCheckboxes() {
    if (!currentWorkbook) return;

    try {
      const headerRow = parseInt(headerRowIndexInput.value, 10);
      if (headerRow < 1) {
        showStatus("⚠️ 表头行必须 >= 1", true);
        return;
      }
      const headerIndex = headerRow - 1;

      const firstSheetName = currentWorkbook.SheetNames[0];
      const sheet = currentWorkbook.Sheets[firstSheetName];

      const range = XLSX.utils.decode_range(sheet['!ref']);
      const startCol = range.s.c;
      const endCol = range.e.c;

      const allRows = XLSX.utils.sheet_to_json(sheet, { header: 1 });

      if (allRows.length <= headerIndex) {
        showStatus(`⚠️ Excel 中不存在第 ${headerRow} 行`, true);
        columnControls.innerHTML = "";
        columnItemsList.innerHTML = "";
        insertColumnSelect.innerHTML = ""; // **** [新] ****
        return;
      }

      const rowData = allRows[headerIndex] || [];

      // 1. 清空
      columnControls.innerHTML = '';
      columnItemsList.innerHTML = '';
      insertColumnSelect.innerHTML = ''; // **** [新] ****

      // 2. 创建 "全选" / "全不selectNoneBtn" / "搜索" (不变)
      const searchInput = document.createElement('input');
      searchInput.type = 'text';
      searchInput.placeholder = '搜索列名 (A, B, C...)';

      const selectAllBtn = document.createElement('button');
      selectAllBtn.type = 'button';
      selectAllBtn.id = 'selectAllCols';
      selectAllBtn.textContent = '全选';

      const selectNoneBtn = document.createElement('button');
      selectNoneBtn.type = 'button';
      selectNoneBtn.id = 'selectNoneCols';
      selectNoneBtn.textContent = '全不选';

      columnControls.appendChild(searchInput);
      columnControls.appendChild(selectAllBtn);
      columnControls.appendChild(selectNoneBtn);

      // 3. 绑定事件 (不变)
      selectAllBtn.addEventListener('click', () => {
        columnItemsList.querySelectorAll('.column-checkbox').forEach(cb => cb.checked = true);
      });
      selectNoneBtn.addEventListener('click', () => {
        columnItemsList.querySelectorAll('.column-checkbox').forEach(cb => cb.checked = false);
      });

      searchInput.addEventListener('input', (e) => {
        const searchTerm = e.target.value.toLowerCase();
        const allColItems = columnItemsList.querySelectorAll('.column-item');
        allColItems.forEach(item => {
          const labelText = item.textContent.toLowerCase();
          if (labelText.includes(searchTerm)) {
            item.style.display = 'inline-flex';
          } else {
            item.style.display = 'none';
          }
        });
      });

      // 4. 动态创建复选框 (标签样式) (不变)
      for (let c = startCol; c <= endCol; c++) {
        const header = rowData[c];
        const index = c;

        const label = document.createElement('label');
        label.className = 'column-item';

        const safeHeader = header ? String(header).trim() : `(空)`;
        const colLetter = XLSX.utils.encode_col(index);
        const fullHeader = `${safeHeader} (${colLetter})`;

        label.innerHTML = `
          <input type="checkbox" class="column-checkbox" value="${index}" checked>
          ${safeHeader} <span class="col-letter">(${colLetter})</span>
        `;
        columnItemsList.appendChild(label);

        // 5. **** [新] **** 同时填充 "插入此列" 下拉菜单
        const option = document.createElement('option');
        option.value = index;
        option.textContent = fullHeader;
        insertColumnSelect.appendChild(option);
      }

    } catch (err) {
      console.error("渲染复选框时出错:", err);
      showStatus("❌ 渲染表头失败", true);
    }
  }


  // (旧的辅助函数)
  function showStatus(message, isError) {
    // ... (此函数保持不变) ...
    status.textContent = message;
    status.style.color = isError ? "red" : "green";
  }

  // --- 6. 启动！-----------------------------------------------
  loadPopupData();
});



// -------------------------------------------------------------------
// (以下是解析函数)
// -------------------------------------------------------------------

/**
 * 解析 TXT 文本 (保持不变)
 */
function parseTxt(text, maxItems) {
  // ... (此函数保持不变) ...
  const lines = text.split(/\r?\n/).filter(line => line.trim() !== '');
  const phrases = [];

  for (let i = 0; i < lines.length && i < maxItems; i++) {
    const line = lines[i];
    phrases.push({
      label: line.substring(0, 50) + (line.length > 50 ? '...' : ''),
      value: line
    });
  }
  return phrases;
}

/**
 * **** [全新] **** 解析 Excel 文件 (v4) - 按行模式
 * @param {object} workbook - 缓存的 SheetJS workbook 对象
 * @param {number} maxItems
 * @param {Array<number>} selectedColumnIndices (例如 [0, 2, 3])
 * @param {number} headerRow - 1-based, 表头所在的行号
 * @param {number} insertColumnIndex - 当点击时，要插入的列的索引
 * @returns {Array}
 */
function parseExcel_v4(workbook, maxItems, selectedColumnIndices, headerRow, insertColumnIndex) {
  const phrases = [];
  let itemCount = 0;

  // 数据从表头行的下一行开始
  const dataStartRowIndex = headerRow;

  // 遍历所有工作表
  workbook.SheetNames.forEach(sheetName => {
    if (itemCount >= maxItems) return;

    const sheet = workbook.Sheets[sheetName];
    if (!sheet['!ref']) return;

    const range = XLSX.utils.decode_range(sheet['!ref']);

    // (新) 遍历所有行
    for (let r = dataStartRowIndex; r <= range.e.r; r++) {
      if (itemCount >= maxItems) break;

      let rowLabel = "";    // 用于搜索和显示 (e.g., "张三 | 138... | beijing")
      let rowValue = "";    // 用于插入 (e.g., "138...")

      let hasData = false; // 标记此行是否有数据

      // (新) 在每一行中，只遍历我们勾选的列
      for (const c of selectedColumnIndices) {
        if (c > range.e.c) continue;

        const cellAddress = XLSX.utils.encode_cell({ r: r, c: c });
        const cell = sheet[cellAddress];

        let cellString = "";
        if (cell && cell.w !== null && cell.w !== undefined) {
          cellString = String(cell.w).trim();
        }

        if (cellString !== '') {
          hasData = true;
        }

        // 1. 构建 Label (用于搜索和显示)
        rowLabel += cellString + " | ";

        // 2. 检查此列是否是我们要插入的列
        if (c === insertColumnIndex) {
          rowValue = cellString;
        }
      } // 结束列循环

      // 清理 Label
      rowLabel = rowLabel.slice(0, -3); // 移除最后的 " | "

      // 如果这一行有数据，并且要插入的值也找到了 (或至少label有值)，则保存
      if (hasData) {
        phrases.push({
          label: rowLabel,
          value: rowValue
        });
        itemCount++;
      }
    } // 结束行循环
  }); // 结束工作表循环

  return phrases;
}