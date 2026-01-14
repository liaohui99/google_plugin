/**
 * 弹出页面逻辑
 * 负责处理用户交互，包括：
 * 1. 生成总结按钮点击事件
 * 2. 保存设置按钮点击事件
 * 3. 复制总结功能
 * 4. 折叠面板控制
 * 5. 自定义模型配置
 * 6. 与background.js通信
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
});

/**
 * 初始化事件监听
 */
function initEventListeners() {
  // 生成总结按钮
  const generateBtn = document.getElementById('generateSummary');
  generateBtn.addEventListener('click', handleGenerateSummary);
  
  // 保存设置按钮
  const saveBtn = document.getElementById('saveSettings');
  saveBtn.addEventListener('click', handleSaveSettings);
  
  // 复制总结按钮
  const copyBtn = document.getElementById('copySummary');
  copyBtn.addEventListener('click', handleCopySummary);
  
  // 设置图标点击事件
  const settingsIcon = document.getElementById('settingsIcon');
  settingsIcon.addEventListener('click', () => {
    // 跳转到选项页面
    chrome.runtime.openOptionsPage();
  });
  
  // 折叠面板
  const collapsibles = document.querySelectorAll('.collapsible');
  collapsibles.forEach(collapsible => {
    collapsible.addEventListener('click', handleCollapsibleToggle);
  });
  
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
 * 处理生成总结按钮点击事件
 */
async function handleGenerateSummary() {
  // 显示加载状态
  showStatus('正在生成总结...', 'loading');
  
  try {
    // 向background.js发送生成总结请求
    const response = await chrome.runtime.sendMessage({ action: 'generateSummary' });
    
    if (response.success) {
      // 显示总结结果
      document.getElementById('summaryContent').textContent = response.summary;
      showStatus('总结生成成功！', 'success');
    } else {
      // 显示错误信息
      showStatus(`生成失败：${response.error}`, 'error');
    }
    
  } catch (error) {
    console.error('生成总结失败:', error);
    showStatus(`生成失败：${error.message}`, 'error');
  }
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
 * 处理复制总结按钮点击事件
 */
async function handleCopySummary() {
  const summaryContent = document.getElementById('summaryContent');
  const summaryText = summaryContent.textContent;
  
  if (!summaryText) {
    showStatus('没有可复制的总结内容', 'error');
    return;
  }
  
  try {
    // 复制到剪贴板
    await navigator.clipboard.writeText(summaryText);
    showStatus('总结已复制到剪贴板！', 'success');
    
  } catch (error) {
    console.error('复制失败:', error);
    showStatus(`复制失败：${error.message}`, 'error');
  }
}

/**
 * 复制文本到剪贴板
 * @param {string} text 要复制的文本
 * @param {string} successMessage 成功提示信息
 */
async function copyToClipboard(text, successMessage) {
  try {
    // 复制到剪贴板
    await navigator.clipboard.writeText(text);
    showStatus(successMessage, 'success');
  } catch (error) {
    console.error('复制失败:', error);
    showStatus(`复制失败：${error.message}`, 'error');
  }
}

/**
 * 处理双击网站事件
 * @param {Event} event 点击事件
 * @param {string} url 要复制的URL
 */
function handleDoubleClickWebsite(event, url) {
  // 阻止事件冒泡到父元素
  event.stopPropagation();
  
  // 确保双击不在删除按钮上触发
  if (event.target.classList.contains('delete-website-btn')) {
    return;
  }
  
  // 复制URL
  copyToClipboard(url, '已复制网站');
}

/**
 * 处理折叠面板切换
 */
function handleCollapsibleToggle() {
  this.classList.toggle('active');
  const content = this.nextElementSibling;
  content.classList.toggle('show');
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
      const provider = response.provider || 'openai';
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
    }
    
  } catch (error) {
    console.error('加载设置失败:', error);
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
        toggleBtn.textContent = subUrlsContainer.classList.contains('hidden') ? '➢' : '➢';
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
    
    // 添加双击复制事件
    mainDomainContainer.addEventListener('dblclick', (event) => {
      handleDoubleClickWebsite(event, group.domain);
    });
    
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
        
        // 添加双击复制事件
        subUrlItem.addEventListener('dblclick', (event) => {
          handleDoubleClickWebsite(event, url);
        });
        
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
 * 提取URL的顶级域名（用于匹配）
 * @param {string} url URL地址
 * @returns {string} 顶级域名（不带协议）
 */
function extractRootDomain(url) {
  try {
    const urlObj = new URL(url);
    return urlObj.hostname;
  } catch (error) {
    console.error('提取域名失败:', error);
    return '';
  }
}

/**
 * 检查域名是否匹配黑名单规则
 * @param {string} url URL
 * @param {string} pattern 黑名单模式
 * @returns {boolean} 是否匹配
 */
function isDomainMatch(url, pattern) {
  const hostname = extractRootDomain(url);
  if (!hostname) return false;
  
  // 精确匹配
  if (hostname === pattern) {
    return true;
  }
  
  // 通配符匹配 *.example.com
  if (pattern.startsWith('*.')) {
    const domainPattern = pattern.slice(2);
    if (hostname.endsWith(domainPattern)) {
      return true;
    }
  }
  
  // 以指定后缀结尾的匹配
  if (hostname.endsWith('.' + pattern)) {
    return true;
  }
  
  return false;
}

/**
 * 获取匹配指定黑名单模式的已索引网站
 * @param {Array} websites 已索引网站列表
 * @param {string} domain 黑名单域名模式
 * @returns {Array} 匹配的网站列表
 */
function getMatchingWebsites(websites, domain) {
  return websites.filter(url => isDomainMatch(url, domain));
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
