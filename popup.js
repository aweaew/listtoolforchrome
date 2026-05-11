document.addEventListener("DOMContentLoaded", () => {
  const searchBox = document.getElementById("searchBox");
  const resultsList = document.getElementById("resultsList");
  const manageLink = document.getElementById("manageLink");

  let allPhrases = [];
  let filteredPhrases = [];
  let selectedIndex = 0; 

  // --- 1. 启动时加载数据和焦点 ---
  searchBox.focus();
  loadActiveList();

  // --- 2. 核心功能：加载并过滤 ---
  function loadActiveList() {
    // ... (此函数已更新) ...
    chrome.storage.local.get(["allData"], (result) => {
      if (!result.allData || !result.allData.activeListID || !result.allData.savedLists) {
        renderList([{ label: "请先管理列表并创建内容", value: null, empty: true }]);
        return;
      }
      
      const activeList = result.allData.savedLists[result.allData.activeListID];
      if (!activeList || !activeList.phrases || activeList.phrases.length === 0) {
        renderList([{ label: "当前列表为空", value: null, empty: true }]);
        return;
      }

      allPhrases = activeList.phrases;
      
      const displayLimit = activeList.maxItems || 200; 
      
      filterAndRender("", displayLimit); // 传递这个限制
    });
  }

  // **** [已更新] ****
  function filterAndRender(searchTerm, displayLimit = 200) {
    if (searchTerm === "") {
      filteredPhrases = allPhrases.slice(0, displayLimit);
    } else {
      // 搜索
      const lowerSearchTerm = searchTerm.toLowerCase();
      filteredPhrases = allPhrases.filter(item => {
        // **** [关键修复] ****
        // 在“行模式”下，我们只搜索 Label，因为 Value 只是用于插入的
        const searchableLabel = item.label || "";
        return searchableLabel.toLowerCase().includes(lowerSearchTerm);
      });
    }
    
    if (filteredPhrases.length === 0) {
      renderList([{ label: `无匹配项: "${searchTerm}"`, value: null, empty: true }]);
    } else {
      renderList(filteredPhrases);
    }
  }

 function renderList(phrases) {
  resultsList.innerHTML = "";
  selectedIndex = 0;

  phrases.forEach((item, index) => {
    const li = document.createElement("li");
    // 设置样式：文字左，图标右
    li.style = "display: flex; justify-content: space-between; align-items: center; padding: 5px 10px;";

    if (item.empty) {
      li.textContent = item.label;
      li.classList.add("empty");
    } else {
      // --- 1. 左侧文字部分 ---
      const textSpan = document.createElement('span');
      textSpan.textContent = item.label;
      textSpan.style = "flex-grow: 1; cursor: pointer;";
      textSpan.onclick = () => injectText(item.value);

      // --- 2. 右侧截图图标 ---
      const capBtn = document.createElement('span');
      capBtn.textContent = "📸";
      capBtn.style = "cursor: pointer; padding-left: 10px; opacity: 0.7;";
      capBtn.title = "点击截图并保存";
      
      capBtn.onclick = (e) => {
        e.stopPropagation(); // 防止点击图标时触发文字注入
        
        // ✅ 修正：读取 allData，而不是直接读取 askNameBeforeCapture
        chrome.storage.local.get(["allData"], (res) => {
          let fileName = item.value;
          
          // ✅ 修正：从 res.allData 中获取配置
          // 逻辑：如果 allData 存在 且 askNameBeforeCapture 为 true
          if (res.allData && res.allData.askNameBeforeCapture) {
            const userInput = prompt("确认截图文件名：", item.value);
            if (userInput === null) return; 
            if (userInput.trim() !== "") fileName = userInput.trim();
          }

          chrome.runtime.sendMessage({ 
            type: "captureAndDownload", 
            fileName: fileName 
          });
        });
        
        // 视觉反馈 (可选，放在这里或 callback 里都可以)
        const oldTxt = capBtn.textContent;
        capBtn.textContent = "⌛";
        setTimeout(() => { capBtn.textContent = oldTxt; }, 1000);
      };
      
      li.appendChild(textSpan);
      li.appendChild(capBtn);
      li.dataset.value = item.value;

      if (index === 0) li.classList.add("selected");
    }
    resultsList.appendChild(li);
  });
}

  // --- 3. 核心功能：注入文本 ---
  function injectText(text) {
    // ... (此函数保持不变) ...
    // [注意] 即使 text 是空字符串 "" (如果Excel单元格为空)，
    // 注入一个空字符串也是正确的行为 (清空输入框)
    if (text === null || text === undefined) return; 
    
    chrome.runtime.sendMessage(
      { type: "injectText", text: text }, 
      () => {
        window.close();
      }
    );
  }

  // --- 4. 事件监听器 ---

  // 搜索框输入
  searchBox.addEventListener("input", (e) => {
    // ... (此函数保持不变) ...
    filterAndRender(e.target.value);
  });

  

  // 键盘操作 (Enter, Up, Down)
  searchBox.addEventListener("keydown", (e) => {
    // ... (此函数保持不变) ...
    switch(e.key) {
      case "Enter":
        e.preventDefault();
        const selectedLi = resultsList.querySelector(".selected");
        if (selectedLi) {
          injectText(selectedLi.dataset.value);
        }
        break;
      
      case "ArrowDown":
        e.preventDefault();
        updateSelection(1);
        break;

      case "ArrowUp":
        e.preventDefault();
        updateSelection(-1);
        break;
    }
  });

  // 打开管理页面
  manageLink.addEventListener("click", () => {
    // ... (此函数保持不变) ...
    chrome.runtime.openOptionsPage();
  });

  // 键盘导航辅助函数
  function updateSelection(direction) {
    // ... (此函数保持不变) ...
    const items = resultsList.querySelectorAll("li:not(.empty)");
    if (items.length === 0) return;

    items[selectedIndex].classList.remove("selected");

    selectedIndex += direction;
    if (selectedIndex < 0) {
      selectedIndex = 0;
    } else if (selectedIndex >= items.length) {
      selectedIndex = items.length - 1;
    }

    const newItem = items[selectedIndex];
    newItem.classList.add("selected");
    
    newItem.scrollIntoView({ block: "nearest" });
  }

});