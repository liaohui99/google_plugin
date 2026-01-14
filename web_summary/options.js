/**
 * 选项页面逻辑
 * 负责处理用户交互，包括：
 * 1. 保存设置按钮点击事件
 * 2. 网站管理功能
 * 3. 黑名单管理功能
 * 4. 与background.js通信
 */

// DOM加载完成后初始化
document.addEventListener('DOMContentLoaded', async () => {
  // 初始化UI事件监听
  initEventListeners();
  
  // 加载设置
  await loadSettings();
  
  // 加载网站列表
  await loadWebsites();
  
  // 加载黑名单
  await loadBlacklist();
  
  // 初始化快照管理功能
  await initSnapshotManagement();
});

/**
 * 初始化事件监听
 */
function initEventListeners() {
  // 侧边栏菜单切换
  const menuLinks = document.querySelectorAll('.sidebar-menu a');
  menuLinks.forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      
      // 获取目标面板ID
      const targetPanel = link.getAttribute('data-panel');
      
      // 移除所有菜单项的激活状态
      menuLinks.forEach(menuLink => {
        menuLink.classList.remove('active');
      });
      
      // 隐藏所有内容面板
      const panels = document.querySelectorAll('.content-panel');
      panels.forEach(panel => {
        panel.classList.remove('active');
      });
      
      // 添加当前菜单项的激活状态
      link.classList.add('active');
      
      // 显示目标内容面板
      const target = document.getElementById(targetPanel);
      if (target) {
        target.classList.add('active');
      }
    });
  });
  
  // 保存设置按钮
  const saveBtn = document.getElementById('saveSettings');
  saveBtn.addEventListener('click', handleSaveSettings);
  
  // AI提供商选择器变化监听
  const aiProvider = document.getElementById('aiProvider');
  aiProvider.addEventListener('change', handleAiProviderChange);
  
  // 网站管理事件监听
  const addWebsiteBtn = document.getElementById('addWebsite');
  addWebsiteBtn.addEventListener('click', handleAddWebsite);
  
  // 新网站输入框回车事件
  const newWebsiteInput = document.getElementById('newWebsite');
  newWebsiteInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      handleAddWebsite();
    }
  });
  
  // 黑名单事件监听
  const addBlacklistBtn = document.getElementById('addBlacklist');
  addBlacklistBtn.addEventListener('click', handleAddBlacklist);
  
  // 新黑名单输入框回车事件
  const newBlacklistInput = document.getElementById('newBlacklistDomain');
  newBlacklistInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      handleAddBlacklist();
    }
  });
}

/**
 * 处理AI提供商变化事件
 */
function handleAiProviderChange() {
  const provider = document.getElementById('aiProvider').value;
  const customConfig = document.getElementById('customModelConfig');
  
  // 显示或隐藏自定义模型配置
  if (provider === 'custom') {
    customConfig.classList.remove('hidden');
  } else {
    customConfig.classList.add('hidden');
  }
}

/**
 * 处理保存设置按钮点击事件
 */
async function handleSaveSettings() {
  // 获取表单数据
  const provider = document.getElementById('aiProvider').value;
  const apiKey = document.getElementById('apiKey').value;
  const summaryLength = document.getElementById('summaryLength').value;
  
  // 验证API密钥
  if (!apiKey) {
    showStatus('请输入API密钥', 'error');
    return;
  }
  
  // 自定义模型额外验证
  let customBaseUrl = '';
  let customModelName = '';
  if (provider === 'custom') {
    customBaseUrl = document.getElementById('customBaseUrl').value;
    customModelName = document.getElementById('customModelName').value;
    
    if (!customBaseUrl) {
      showStatus('请输入自定义模型的Base URL', 'error');
      return;
    }
    
    if (!customModelName) {
      showStatus('请输入自定义模型的Model Name', 'error');
      return;
    }
  }
  
  try {
    // 保存API密钥
    const response = await chrome.runtime.sendMessage({
      action: 'saveApiKey',
      provider: provider,
      apiKey: apiKey,
      customBaseUrl: customBaseUrl,
      customModelName: customModelName
    });
    
    // 保存总结长度设置
    await chrome.storage.sync.set({ 
      summaryLength: summaryLength,
      customBaseUrl: customBaseUrl,
      customModelName: customModelName
    });
    
    if (response.success) {
      showStatus('设置保存成功！', 'success');
    } else {
      showStatus(`保存失败：${response.error}`, 'error');
    }
    
  } catch (error) {
    console.error('保存设置失败:', error);
    showStatus(`保存失败：${error.message}`, 'error');
  }
}

/**
 * 显示状态信息
 * @param {string} message 状态消息
 * @param {string} type 状态类型：success, error, info, loading
 */
function showStatus(message, type) {
  const statusEl = document.getElementById('status');
  
  // 移除旧的状态类
  statusEl.className = 'status';
  
  // 添加新的状态类
  statusEl.classList.add(`status-${type}`);
  
  // 设置消息内容
  statusEl.textContent = message;
  
  // 显示状态
  statusEl.classList.remove('hidden');
  
  // 3秒后自动隐藏非加载状态
  if (type !== 'loading') {
    setTimeout(() => {
      statusEl.classList.add('hidden');
    }, 3000);
  }
}

/**
 * 加载设置
 */
async function loadSettings() {
  try {
    // 从background.js获取设置
    const response = await chrome.runtime.sendMessage({ action: 'getSettings' });
    
    if (!response.error) {
      // 更新UI设置
      const provider = response.provider || 'custom';
      document.getElementById('aiProvider').value = provider;
      document.getElementById('apiKey').value = response.apiKey || '';
      document.getElementById('summaryLength').value = response.summaryLength || 'medium';
      
      // 加载自定义模型设置
      document.getElementById('customBaseUrl').value = response.customBaseUrl || '';
      document.getElementById('customModelName').value = response.customModelName || '';
      
      // 根据提供商类型显示/隐藏自定义配置
      const customConfig = document.getElementById('customModelConfig');
      if (provider === 'custom') {
        customConfig.classList.remove('hidden');
      } else {
        customConfig.classList.add('hidden');
      }
    } else {
      console.error('加载设置失败:', response.error);
      showStatus(`加载设置失败：${response.error}`, 'error');
    }
    
  } catch (error) {
    console.error('加载设置失败:', error);
    showStatus(`加载设置失败：${error.message}`, 'error');
  }
}

/**
 * 处理添加网站按钮点击事件
 */
async function handleAddWebsite() {
  const newWebsiteInput = document.getElementById('newWebsite');
  const websiteUrl = newWebsiteInput.value.trim();
  
  if (!websiteUrl) {
    showStatus('请输入网站URL', 'error');
    return;
  }
  
  try {
    // 向background.js发送添加网站请求
    const response = await chrome.runtime.sendMessage({
      action: 'addWebsite',
      website: websiteUrl
    });
    
    if (response.success) {
      showStatus('网站添加成功！', 'success');
      // 清空输入框
      newWebsiteInput.value = '';
      // 重新加载网站列表
      await loadWebsites();
    } else {
      showStatus(`添加失败：${response.error}`, 'error');
    }
    
  } catch (error) {
    console.error('添加网站失败:', error);
    showStatus(`添加失败：${error.message}`, 'error');
  }
}

/**
 * 处理删除网站按钮点击事件
 */
async function handleDeleteWebsite(websiteUrl) {
  try {
    // 向background.js发送删除网站请求
    const response = await chrome.runtime.sendMessage({
      action: 'deleteWebsite',
      website: websiteUrl
    });
    
    if (response.success) {
      showStatus('网站删除成功！', 'success');
      // 重新加载网站列表
      await loadWebsites();
      // 重新加载黑名单列表（可能需要更新移除已索引按钮）
      await loadBlacklist();
    } else {
      showStatus(`删除失败：${response.error}`, 'error');
    }
    
  } catch (error) {
    console.error('删除网站失败:', error);
    showStatus(`删除失败：${error.message}`, 'error');
  }
}

/**
 * 加载网站列表
 */
async function loadWebsites() {
  try {
    // 向background.js发送获取网站列表请求
    const response = await chrome.runtime.sendMessage({ action: 'getWebsites' });
    
    if (response.success) {
      // 显示网站列表
      displayWebsites(response.websites);
    } else {
      console.error('加载网站列表失败:', response.error);
      showStatus(`加载网站列表失败：${response.error}`, 'error');
      // 显示空列表
      displayWebsites([]);
    }
    
  } catch (error) {
    console.error('加载网站列表失败:', error);
    showStatus(`加载网站列表失败：${error.message}`, 'error');
    // 显示空列表
    displayWebsites([]);
  }
}

/**
 * 提取URL的顶级域名
 * @param {string} url URL地址
 * @returns {string} 顶级域名（带协议）
 */
function extractDomain(url) {
  try {
    const urlObj = new URL(url);
    return `${urlObj.protocol}//${urlObj.hostname}/`;
  } catch (error) {
    console.error('提取域名失败:', error);
    return url;
  }
}

/**
 * 对网站列表进行分组，相同域名的网站放在一起
 * @param {Array} websites 网站列表数组
 * @returns {Object} 分组后的网站对象
 */
function groupWebsitesByDomain(websites) {
  const groups = {};
  
  websites.forEach(website => {
    const domain = extractDomain(website);
    
    if (!groups[domain]) {
      groups[domain] = {
        domain: domain,
        urls: []
      };
    }
    
    // 只添加非顶级域名的URL到子列表
    if (website !== domain) {
      groups[domain].urls.push(website);
    }
  });
  
  return groups;
}

/**
 * 显示网站列表
 * @param {Array} websites 网站列表数组
 */
function displayWebsites(websites) {
  const websitesList = document.getElementById('websitesList');
  
  // 清空现有列表
  websitesList.innerHTML = '';
  
  if (websites.length === 0) {
    // 显示空状态
    websitesList.innerHTML = '<div style="text-align: center; color: #718096; padding: 16px; font-size: 14px;">暂无保存的网站</div>';
    return;
  }
  
  // 对网站进行分组
  const groupedWebsites = groupWebsitesByDomain(websites);
  
  // 生成分组后的网站列表
  Object.values(groupedWebsites).forEach(group => {
    // 创建域名项
    const domainItem = document.createElement('div');
    domainItem.className = 'website-group';
    
    // 主域名容器
    const mainDomainContainer = document.createElement('div');
    mainDomainContainer.className = 'website-item';
    
    // 域名折叠按钮
    const toggleBtn = document.createElement('button');
    toggleBtn.className = 'toggle-domain-btn';
    toggleBtn.textContent = group.urls.length > 0 ? '➢' : '➢';
    toggleBtn.addEventListener('click', () => {
      const subUrlsContainer = domainItem.querySelector('.sub-urls-container');
      if (subUrlsContainer) {
        subUrlsContainer.classList.toggle('hidden');
        toggleBtn.textContent = subUrlsContainer.classList.contains('hidden') ? '➢' : '▼';
      }
    });
    
    // 域名URL
    const domainUrl = document.createElement('div');
    domainUrl.className = 'website-url';
    domainUrl.textContent = group.domain;
    domainUrl.title = group.domain; // 添加title属性，鼠标悬浮显示完整地址
    
    // 删除按钮
    const deleteDomainBtn = document.createElement('button');
    deleteDomainBtn.className = 'delete-website-btn';
    deleteDomainBtn.textContent = '删除';
    deleteDomainBtn.addEventListener('click', () => handleDeleteWebsite(group.domain));
    
    // 组装主域名项
    mainDomainContainer.appendChild(toggleBtn);
    mainDomainContainer.appendChild(domainUrl);
    mainDomainContainer.appendChild(deleteDomainBtn);
    
    domainItem.appendChild(mainDomainContainer);
    
    // 创建子URL容器
    if (group.urls.length > 0) {
      const subUrlsContainer = document.createElement('div');
      subUrlsContainer.className = 'sub-urls-container hidden'; // 默认隐藏
      
      // 生成子URL项
      group.urls.forEach(url => {
        const subUrlItem = document.createElement('div');
        subUrlItem.className = 'sub-url-item';
        
        // 子URL显示
        const subUrlText = document.createElement('div');
        subUrlText.className = 'sub-url-text';
        subUrlText.textContent = url;
        subUrlText.title = url; // 添加title属性，鼠标悬浮显示完整地址
        
        // 子URL删除按钮
        const deleteSubUrlBtn = document.createElement('button');
        deleteSubUrlBtn.className = 'delete-website-btn';
        deleteSubUrlBtn.textContent = '删除';
        deleteSubUrlBtn.addEventListener('click', () => handleDeleteWebsite(url));
        
        // 组装子URL项
        subUrlItem.appendChild(subUrlText);
        subUrlItem.appendChild(deleteSubUrlBtn);
        
        subUrlsContainer.appendChild(subUrlItem);
      });
      
      domainItem.appendChild(subUrlsContainer);
    }
    
    websitesList.appendChild(domainItem);
  });
}

/**
 * 处理添加黑名单按钮点击事件
 */
async function handleAddBlacklist() {
  const newBlacklistInput = document.getElementById('newBlacklistDomain');
  const domain = newBlacklistInput.value.trim();
  
  if (!domain) {
    showStatus('请输入域名', 'error');
    return;
  }
  
  try {
    // 向background.js发送添加黑名单请求
    const response = await chrome.runtime.sendMessage({
      action: 'addToBlacklist',
      domain: domain
    });
    
    if (response.success) {
      showStatus('已添加到黑名单！', 'success');
      // 清空输入框
      newBlacklistInput.value = '';
      // 重新加载黑名单列表
      await loadBlacklist();
    } else {
      showStatus(`添加失败：${response.error}`, 'error');
    }
    
  } catch (error) {
    console.error('添加黑名单失败:', error);
    showStatus(`添加失败：${error.message}`, 'error');
  }
}

/**
 * 处理从黑名单中删除域名
 */
async function handleDeleteBlacklist(domain) {
  try {
    // 向background.js发送从黑名单删除请求
    const response = await chrome.runtime.sendMessage({
      action: 'removeFromBlacklist',
      domain: domain
    });
    
    if (response.success) {
      showStatus('已从黑名单移除！', 'success');
      // 重新加载黑名单列表
      await loadBlacklist();
    } else {
      showStatus(`移除失败：${response.error}`, 'error');
    }
    
  } catch (error) {
    console.error('从黑名单移除失败:', error);
    showStatus(`移除失败：${error.message}`, 'error');
  }
}

/**
 * 处理移除已索引网站按钮点击事件
 * @param {string} domain 黑名单域名（支持根域名匹配）
 */
async function handleRemoveIndexedWebsites(domain) {
  try {
    // 获取当前已索引网站列表
    const websitesResponse = await chrome.runtime.sendMessage({ action: 'getWebsites' });
    if (!websitesResponse.success) {
      showStatus('获取网站列表失败', 'error');
      return;
    }
    
    const websites = websitesResponse.websites;
    let removedCount = 0;
    
    // 筛选出所有以该域名开头的已索引网站
    const matchingWebsites = websites.filter(url => url.startsWith(domain));
    
    if (matchingWebsites.length === 0) {
      showStatus('没有匹配的已索引网站', 'info');
      return;
    }
    
    // 逐个删除匹配的网站
    for (const url of matchingWebsites) {
      const deleteResponse = await chrome.runtime.sendMessage({
        action: 'deleteWebsite',
        website: url
      });
      
      if (deleteResponse.success) {
        removedCount++;
      }
    }
    
    if (removedCount > 0) {
      showStatus(`已从已索引网站移除 ${removedCount} 个匹配项！`, 'success');
      // 重新加载黑名单列表和网站列表
      await loadBlacklist();
      await loadWebsites();
    } else {
      showStatus('移除失败', 'error');
    }
    
  } catch (error) {
    console.error('移除已索引网站失败:', error);
    showStatus(`移除失败：${error.message}`, 'error');
  }
}

/**
 * 加载黑名单列表
 */
async function loadBlacklist() {
  try {
    // 同时获取黑名单和已索引网站列表
    const [blacklistResponse, websitesResponse] = await Promise.all([
      chrome.runtime.sendMessage({ action: 'getBlacklist' }),
      chrome.runtime.sendMessage({ action: 'getWebsites' })
    ]);
    
    if (blacklistResponse.success) {
      // 显示黑名单列表，传入已索引网站列表用于检查
      const websites = websitesResponse.success ? websitesResponse.websites : [];
      displayBlacklist(blacklistResponse.blacklist, websites);
    } else {
      console.error('加载黑名单失败:', blacklistResponse.error);
      showStatus(`加载黑名单失败：${blacklistResponse.error}`, 'error');
      // 显示空列表
      displayBlacklist([], []);
    }
    
  } catch (error) {
    console.error('加载黑名单失败:', error);
    showStatus(`加载黑名单失败：${error.message}`, 'error');
    // 显示空列表
    displayBlacklist([], []);
  }
}

/**
 * 显示黑名单列表
 * @param {Array} blacklist 黑名单数组
 * @param {Array} websites 已索引网站列表（用于检查匹配）
 */
function displayBlacklist(blacklist, websites = []) {
  const blacklistList = document.getElementById('blacklistList');
  
  // 清空现有列表
  blacklistList.innerHTML = '';
  
  if (blacklist.length === 0) {
    // 显示空状态
    blacklistList.innerHTML = '<div style="text-align: center; color: #718096; padding: 16px; font-size: 14px;">暂无黑名单域名</div>';
    return;
  }
  
  // 生成黑名单项
  blacklist.forEach(domain => {
    const blacklistItem = document.createElement('div');
    blacklistItem.className = 'website-item';
    
    // 检查域名是否存在于已索引网站列表中（支持根域名匹配）
    const hasMatchingWebsites = websites.some(url => url.startsWith(domain));
    
    // 域名显示
    const domainText = document.createElement('div');
    domainText.className = 'website-url';
    domainText.textContent = domain;
    domainText.title = domain;
    
    // 删除按钮（从黑名单移除）
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'delete-website-btn';
    deleteBtn.textContent = '移除';
    deleteBtn.addEventListener('click', () => handleDeleteBlacklist(domain));
    
    // 组装项：域名 -> 移除已索引按钮 -> 移除按钮
    blacklistItem.appendChild(domainText);
    
    // 如果有匹配的已索引网站，添加"移除已索引"按钮
    if (hasMatchingWebsites) {
      const removeIndexedBtn = document.createElement('button');
      removeIndexedBtn.className = 'delete-website-btn';
      removeIndexedBtn.textContent = '移除已索引';
      removeIndexedBtn.style.color = 'red';
      removeIndexedBtn.style.marginRight = '8px';
      removeIndexedBtn.addEventListener('click', () => handleRemoveIndexedWebsites(domain));
      blacklistItem.appendChild(removeIndexedBtn);
    }
    
    blacklistItem.appendChild(deleteBtn);
    
    blacklistList.appendChild(blacklistItem);
  });
}

// ==================== 快照管理功能 ====================

/**
 * 初始化快照管理功能
 */
async function initSnapshotManagement() {
  // 加载快照设置
  await loadSnapshotSettings();
  
  // 加载快照列表
  await loadSnapshots();
  
  // 加载统计信息
  await loadSnapshotStats();
  
  // 初始化快照相关事件监听
  initSnapshotEventListeners();
}

/**
 * 初始化快照相关事件监听
 */
function initSnapshotEventListeners() {
  // 浏览路径按钮
  const browsePathBtn = document.getElementById('browsePath');
  browsePathBtn.addEventListener('click', handleBrowsePath);
  
  // 保存快照设置按钮
  const saveSnapshotSettingsBtn = document.getElementById('saveSnapshotSettings');
  saveSnapshotSettingsBtn.addEventListener('click', handleSaveSnapshotSettings);
  
  // 捕获当前页面按钮
  const captureCurrentPageBtn = document.getElementById('captureCurrentPage');
  captureCurrentPageBtn.addEventListener('click', handleCaptureCurrentPage);
  
  // 清空所有快照按钮
  const clearAllSnapshotsBtn = document.getElementById('clearAllSnapshots');
  clearAllSnapshotsBtn.addEventListener('click', handleClearAllSnapshots);
  
  // 搜索框事件
  const snapshotSearch = document.getElementById('snapshotSearch');
  snapshotSearch.addEventListener('input', debounce(handleSearchSnapshots, 300));
}

/**
 * 防抖函数
 * @param {Function} func 要执行的函数
 * @param {number} wait 等待时间（毫秒）
 * @returns {Function} 防抖后的函数
 */
function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

/**
 * 处理浏览路径按钮点击事件
 */
async function handleBrowsePath() {
  // 浏览器的安全策略要求文件选择必须由用户的实际点击触发
  // 直接在用户点击事件处理程序中创建并触发文件选择
  const input = document.createElement('input');
  input.type = 'file';
  input.webkitdirectory = true;
  input.directory = true;
  input.multiple = false;
  
  // 确保input元素在DOM中
  input.style.position = 'fixed';
  input.style.opacity = '0';
  input.style.pointerEvents = 'none';
  document.body.appendChild(input);
  
  // 处理文件选择结果
  input.onchange = async (event) => {
    try {
      if (event.target.files && event.target.files.length > 0) {
        const file = event.target.files[0];
        // 注意：在浏览器中，由于安全限制，我们无法直接获取完整的文件系统路径
        // 我们只能获取文件名或相对路径
        // 这里我们将使用文件名作为路径（用户可以手动修改）
        const folderName = file.name;
        document.getElementById('snapshotSavePath').value = folderName;
        
        // 验证路径
        const validationResult = await chrome.runtime.sendMessage({
          action: 'validateSnapshotPath',
          path: folderName
        });
        
        if (validationResult.valid) {
          showStatus('路径选择成功！', 'success');
        } else {
          showStatus(`路径验证失败：${validationResult.error}`, 'error');
        }
      }
    } catch (error) {
      console.error('处理路径选择结果失败:', error);
      showStatus(`处理路径选择结果失败：${error.message}`, 'error');
    } finally {
      // 清理临时元素
      document.body.removeChild(input);
    }
  };
  
  // 直接触发文件选择对话框
  // 这必须在用户点击事件处理程序的直接执行链中
  input.click();
}

/**
 * 加载快照设置
 */
async function loadSnapshotSettings() {
  try {
    const response = await chrome.runtime.sendMessage({ action: 'getSnapshotConfig' });
    
    if (response.success && response.config) {
      const config = response.config;
      document.getElementById('snapshotSavePath').value = config.savePath || '';
      document.getElementById('autoSaveSnapshot').checked = config.autoSave || false;
      document.getElementById('snapshotFormat').value = config.format || 'mhtml';
      document.getElementById('maxSnapshots').value = config.maxSnapshots || 100;
    }
  } catch (error) {
    console.error('加载快照设置失败:', error);
    showStatus(`加载快照设置失败：${error.message}`, 'error');
  }
}

/**
 * 处理保存快照设置按钮点击事件
 */
async function handleSaveSnapshotSettings() {
  const savePath = document.getElementById('snapshotSavePath').value.trim();
  const autoSave = document.getElementById('autoSaveSnapshot').checked;
  const format = document.getElementById('snapshotFormat').value;
  const maxSnapshots = parseInt(document.getElementById('maxSnapshots').value, 10);
  
  // 验证最大数量
  if (isNaN(maxSnapshots) || maxSnapshots < 10 || maxSnapshots > 1000) {
    showStatus('最大保存数量必须在10-1000之间', 'error');
    return;
  }
  
  try {
    // 验证路径
    if (savePath) {
      const validationResult = await chrome.runtime.sendMessage({
        action: 'validateSnapshotPath',
        path: savePath
      });
      
      if (!validationResult.valid) {
        showStatus(`路径验证失败：${validationResult.error}`, 'error');
        return;
      }
    }
    
    // 保存设置
    const response = await chrome.runtime.sendMessage({
      action: 'updateSnapshotConfig',
      config: {
        savePath: savePath,
        autoSave: autoSave,
        format: format,
        maxSnapshots: maxSnapshots
      }
    });
    
    if (response.success) {
      showStatus('快照设置保存成功！', 'success');
    } else {
      showStatus(`保存失败：${response.error}`, 'error');
    }
  } catch (error) {
    console.error('保存快照设置失败:', error);
    showStatus(`保存失败：${error.message}`, 'error');
  }
}

/**
 * 处理捕获当前页面按钮点击事件
 */
async function handleCaptureCurrentPage() {
  try {
    showStatus('正在捕获当前页面快照...', 'loading');
    
    const response = await chrome.runtime.sendMessage({ action: 'captureSnapshot' });
    
    if (response.success) {
      showStatus('快照捕获成功！', 'success');
      // 重新加载快照列表和统计
      await loadSnapshots();
      await loadSnapshotStats();
    } else {
      showStatus(`捕获失败：${response.error}`, 'error');
    }
  } catch (error) {
    console.error('捕获快照失败:', error);
    showStatus(`捕获失败：${error.message}`, 'error');
  }
}

/**
 * 处理清空所有快照按钮点击事件
 */
async function handleClearAllSnapshots() {
  const confirmed = confirm('确定要清空所有快照吗？此操作不可撤销。');
  
  if (!confirmed) {
    return;
  }
  
  try {
    const response = await chrome.runtime.sendMessage({ action: 'clearSnapshots' });
    
    if (response.success) {
      showStatus('所有快照已清空！', 'success');
      // 重新加载快照列表和统计
      await loadSnapshots();
      await loadSnapshotStats();
    } else {
      showStatus(`清空失败：${response.error}`, 'error');
    }
  } catch (error) {
    console.error('清空快照失败:', error);
    showStatus(`清空失败：${error.message}`, 'error');
  }
}

/**
 * 处理搜索快照事件
 */
async function handleSearchSnapshots() {
  const searchTerm = document.getElementById('snapshotSearch').value.trim();
  await loadSnapshots({ search: searchTerm });
}

/**
 * 加载快照列表
 * @param {Object} options 过滤选项
 */
async function loadSnapshots(options = {}) {
  try {
    const response = await chrome.runtime.sendMessage({
      action: 'getSnapshots',
      options: options
    });
    
    if (response.success) {
      displaySnapshots(response.snapshots);
    } else {
      console.error('加载快照列表失败:', response.error);
      showStatus(`加载快照列表失败：${response.error}`, 'error');
      displaySnapshots([]);
    }
  } catch (error) {
    console.error('加载快照列表失败:', error);
    showStatus(`加载快照列表失败：${error.message}`, 'error');
    displaySnapshots([]);
  }
}

/**
 * 显示快照列表
 * @param {Array} snapshots 快照列表
 */
function displaySnapshots(snapshots) {
  const snapshotsList = document.getElementById('snapshotsList');
  
  if (snapshots.length === 0) {
    // 快照列表为空时，移除背景和边框样式
    snapshotsList.innerHTML = '<div style="text-align: center; color: #718096; padding: 16px; font-size: 14px;">暂无保存的快照</div>';
    snapshotsList.style.background = 'none';
    snapshotsList.style.border = 'none';
    snapshotsList.style.padding = '0';
    return;
  } else {
    // 快照列表有数据时，恢复原样式
    snapshotsList.style.background = '';
    snapshotsList.style.border = '';
    snapshotsList.style.padding = '';
  }
  
  // 清空现有列表
  snapshotsList.innerHTML = '';
  
  // 生成快照项
  snapshots.forEach(snapshot => {
    const snapshotItem = document.createElement('div');
    snapshotItem.className = 'website-item';
    
    // 格式化日期
    const date = new Date(snapshot.timestamp);
    const dateStr = date.toLocaleDateString('zh-CN') + ' ' + date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    
    // 快照信息容器
    const snapshotInfo = document.createElement('div');
    snapshotInfo.style.flex = '1';
    snapshotInfo.style.overflow = 'hidden';
    
    // 快照标题
    const snapshotTitle = document.createElement('div');
    snapshotTitle.className = 'website-url';
    snapshotTitle.textContent = snapshot.title || 'Untitled';
    snapshotTitle.title = `URL: ${snapshot.url}\n时间: ${dateStr}\n大小: ${formatBytes(snapshot.size)}`;
    
    // 快照URL
    const snapshotUrl = document.createElement('div');
    snapshotUrl.style.fontSize = '12px';
    snapshotUrl.style.color = '#718096';
    snapshotUrl.style.overflow = 'hidden';
    snapshotUrl.style.textOverflow = 'ellipsis';
    snapshotUrl.style.whiteSpace = 'nowrap';
    snapshotUrl.textContent = snapshot.url;
    
    snapshotInfo.appendChild(snapshotTitle);
    snapshotInfo.appendChild(snapshotUrl);
    
    // 时间显示
    const snapshotTime = document.createElement('div');
    snapshotTime.style.fontSize = '12px';
    snapshotTime.style.color = '#718096';
    snapshotTime.style.marginRight = '8px';
    snapshotTime.textContent = dateStr;
    
    // 删除按钮
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'delete-website-btn';
    deleteBtn.textContent = '删除';
    deleteBtn.addEventListener('click', () => handleDeleteSnapshot(snapshot.id));
    
    // 预览按钮
    const previewBtn = document.createElement('button');
    previewBtn.className = 'delete-website-btn';
    previewBtn.textContent = '预览';
    previewBtn.style.marginRight = '8px';
    previewBtn.style.background = '#c6f6d5';
    previewBtn.style.color = '#22543d';
    previewBtn.addEventListener('click', () => handlePreviewSnapshot(snapshot));
    
    snapshotItem.appendChild(snapshotInfo);
    snapshotItem.appendChild(snapshotTime);
    snapshotItem.appendChild(previewBtn);
    snapshotItem.appendChild(deleteBtn);
    
    snapshotsList.appendChild(snapshotItem);
  });
}

/**
 * 处理删除快照事件
 * @param {string} snapshotId 快照ID
 */
async function handleDeleteSnapshot(snapshotId) {
  const confirmed = confirm('确定要删除这个快照吗？');
  
  if (!confirmed) {
    return;
  }
  
  try {
    const response = await chrome.runtime.sendMessage({
      action: 'deleteSnapshot',
      snapshotId: snapshotId
    });
    
    if (response.success) {
      showStatus('快照已删除！', 'success');
      // 重新加载快照列表和统计
      await loadSnapshots();
      await loadSnapshotStats();
    } else {
      showStatus(`删除失败：${response.error}`, 'error');
    }
  } catch (error) {
    console.error('删除快照失败:', error);
    showStatus(`删除失败：${error.message}`, 'error');
  }
}

/**
 * 处理预览快照事件
 * @param {Object} snapshot 快照对象
 */
function handlePreviewSnapshot(snapshot) {
  // 由于MHTML文件无法直接在浏览器中预览，我们显示快照信息
  const previewContent = `
    <div style="padding: 16px;">
      <h3 style="margin-bottom: 16px;">快照信息</h3>
      <p><strong>标题：</strong>${snapshot.title || 'Untitled'}</p>
      <p><strong>URL：</strong><a href="${snapshot.url}" target="_blank" style="color: #4299e1;">${snapshot.url}</a></p>
      <p><strong>时间：</strong>${new Date(snapshot.timestamp).toLocaleString('zh-CN')}</p>
      <p><strong>大小：</strong>${formatBytes(snapshot.size)}</p>
      <p><strong>格式：</strong>${snapshot.format === 'mhtml' ? 'MHTML（完整页面）' : 'HTML'}</p>
      <p style="margin-top: 16px; color: #718096; font-size: 12px;">
        提示：快照文件已保存到您的下载目录。您可以在文件管理器中打开并查看。
      </p>
    </div>
  `;
  
  // 创建预览模态框
  const modal = document.createElement('div');
  modal.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
  `;
  
  const modalContent = document.createElement('div');
  modalContent.style.cssText = `
    background: white;
    border-radius: 8px;
    max-width: 500px;
    width: 90%;
    max-height: 80vh;
    overflow-y: auto;
  `;
  
  const modalHeader = document.createElement('div');
  modalHeader.style.cssText = `
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 16px;
    border-bottom: 1px solid #e2e8f0;
  `;
  modalHeader.innerHTML = '<h3 style="margin: 0;">快照预览</h3>';
  
  const closeBtn = document.createElement('button');
  closeBtn.innerHTML = '&times;';
  closeBtn.style.cssText = `
    background: none;
    border: none;
    font-size: 24px;
    cursor: pointer;
    color: #718096;
  `;
  closeBtn.onclick = () => modal.remove();
  
  modalHeader.appendChild(closeBtn);
  
  const modalBody = document.createElement('div');
  modalBody.innerHTML = previewContent;
  
  modalContent.appendChild(modalHeader);
  modalContent.appendChild(modalBody);
  modal.appendChild(modalContent);
  
  document.body.appendChild(modal);
  
  // 点击背景关闭
  modal.onclick = (e) => {
    if (e.target === modal) {
      modal.remove();
    }
  };
}

/**
 * 加载快照统计信息
 */
async function loadSnapshotStats() {
  try {
    const response = await chrome.runtime.sendMessage({ action: 'getSnapshotStats' });
    
    if (response.success && response.stats) {
      const stats = response.stats;
      document.getElementById('statTotalCount').textContent = stats.totalCount;
      document.getElementById('statTotalSize').textContent = stats.totalSizeFormatted;
    }
  } catch (error) {
    console.error('加载快照统计失败:', error);
  }
}

/**
   * 格式化字节大小
   * @param {number} bytes 字节数
   * @returns {string} 格式化后的大小
   */
  function formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }