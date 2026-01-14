/**
 * 后台脚本
 * 负责处理插件的核心逻辑，包括：
 * 1. 接收来自popup.js的请求
 * 2. 调用content.js提取网页内容
 * 3. 调用AI API生成总结
 * 4. 将总结结果返回给popup.js
 */

// 监听来自popup.js的消息
chrome.runtime.onMessage.addListener(function(request, sender, sendResponse) {
  if (request.action === 'generateSummary') {
    generateSummary(sendResponse);
  } else if (request.action === 'saveApiKey') {
    // 保存API密钥
    saveApiKey(
      request.provider, 
      request.apiKey, 
      request.customBaseUrl, 
      request.customModelName
    ).then(() => {
      sendResponse({ success: true });
    }).catch((error) => {
      sendResponse({ success: false, error: error.message });
    });
  } else if (request.action === 'getSettings') {
    // 获取设置
    getSettings().then((settings) => {
      sendResponse(settings);
    }).catch((error) => {
      sendResponse({ error: error.message });
    });
  } else if (request.action === 'getWebsites') {
    // 获取网站列表
    getWebsitesList().then((websites) => {
      sendResponse({ success: true, websites: websites });
    }).catch((error) => {
      sendResponse({ success: false, error: error.message });
    });
  } else if (request.action === 'addWebsite') {
    // 添加网站
    addWebsiteToList(request.website).then(() => {
      sendResponse({ success: true });
    }).catch((error) => {
      sendResponse({ success: false, error: error.message });
    });
  } else if (request.action === 'deleteWebsite') {
    // 删除网站
    deleteWebsiteFromList(request.website).then(() => {
      sendResponse({ success: true });
    }).catch((error) => {
      sendResponse({ success: false, error: error.message });
    });
  } else if (request.action === 'getBlacklist') {
    // 获取黑名单
    getBlacklist().then((blacklist) => {
      sendResponse({ success: true, blacklist: blacklist });
    }).catch((error) => {
      sendResponse({ success: false, error: error.message });
    });
  } else if (request.action === 'addToBlacklist') {
    // 添加到黑名单
    addToBlacklist(request.domain).then(() => {
      sendResponse({ success: true });
    }).catch((error) => {
      sendResponse({ success: false, error: error.message });
    });
  } else if (request.action === 'removeFromBlacklist') {
    // 从黑名单移除
    removeFromBlacklist(request.domain).then(() => {
      sendResponse({ success: true });
    }).catch((error) => {
      sendResponse({ success: false, error: error.message });
    });
  }
  // 保持消息通道开放，直到sendResponse被调用
  return true;
});

/**
 * 生成网页内容总结
 * @param {function} sendResponse 响应回调函数
 */
async function generateSummary(sendResponse) {
  try {
    // 获取当前激活的标签页
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    if (!tab) {
      throw new Error('无法获取当前标签页');
    }
    
    // 注入content.js并提取内容
    const content = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        // 调用content.js中定义的extractWebContent函数
        return extractWebContent();
      }
    });
    
    const extractedContent = content[0]?.result;
    
    if (!extractedContent || !extractedContent.content) {
      throw new Error('无法提取网页内容');
    }
    
    // 获取API设置
    const settings = await getSettings();
    
    if (!settings.apiKey || !settings.provider) {
      throw new Error('请先配置API密钥');
    }
    
    // 调用AI API生成总结
    const summary = await callAiApi(extractedContent, settings);
    
    // 发送总结结果
    sendResponse({
      success: true,
      summary: summary,
      title: extractedContent.title
    });
    
  } catch (error) {
    console.error('生成总结失败:', error);
    sendResponse({
      success: false,
      error: error.message
    });
  }
}

/**
 * 调用AI API生成总结
 * @param {Object} content 提取的网页内容
 * @param {Object} settings API设置
 * @returns {string} AI生成的总结
 */
async function callAiApi(content, settings) {
  const { provider, apiKey, summaryLength = 'medium', customBaseUrl, customModelName } = settings;
  
  // 根据总结长度设置不同的提示词
  const lengthInstructions = {
    short: '请用50字以内总结',
    medium: '请用100-200字总结',
    long: '请用300字以上详细总结'
  };
  
  // 构建提示词
  const prompt = `请总结以下网页内容，要求：
1. 提炼核心观点和关键信息
2. 保持逻辑清晰，结构完整
3. 使用简洁明了的语言
4. ${lengthInstructions[summaryLength] || lengthInstructions.medium}

网页标题：${content.title}

网页内容：${content.content}`;
  
  let response;
  
  try {
    if (provider === 'openai') {
      // 调用OpenAI API
      response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: 'gpt-3.5-turbo',
          messages: [
            { role: 'system', content: '你是一个专业的内容总结助手，能够准确提炼网页的核心信息。' },
            { role: 'user', content: prompt }
          ],
          temperature: 0.7,
          max_tokens: 500
        })
      });
      
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error?.message || 'OpenAI API调用失败');
      }
      
      return data.choices[0].message.content.trim();
      
    } else if (provider === 'claude') {
      // 调用Claude API
      response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
          model: 'claude-3-haiku-20240307',
          messages: [
            { role: 'user', content: prompt }
          ],
          temperature: 0.7,
          max_tokens: 500
        })
      });
      
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error?.message || 'Claude API调用失败');
      }
      
      return data.content[0].text.trim();
      
    } else if (provider === 'custom') {
      // 调用自定义模型API
      if (!customBaseUrl || !customModelName) {
        throw new Error('自定义模型配置不完整');
      }
      
      response = await fetch(customBaseUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: customModelName,
          messages: [
            { role: 'system', content: '你是一个专业的内容总结助手，能够准确提炼网页的核心信息。' },
            { role: 'user', content: prompt }
          ],
          temperature: 0.7,
          max_tokens: 500
        })
      });
      
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error?.message || '自定义模型API调用失败');
      }
      
      // 假设自定义模型返回格式与OpenAI兼容
      if (data.choices && data.choices[0] && data.choices[0].message) {
        return data.choices[0].message.content.trim();
      } else {
        throw new Error('自定义模型返回格式不兼容');
      }
      
    } else {
      throw new Error('不支持的AI提供商');
    }
    
  } catch (error) {
    console.error('AI API调用失败:', error);
    throw error;
  }
}

/**
 * 保存API密钥到本地存储
 * @param {string} provider AI提供商
 * @param {string} apiKey API密钥
 * @param {string} customBaseUrl 自定义模型Base URL
 * @param {string} customModelName 自定义模型名称
 * @returns {Promise<void>}
 */
async function saveApiKey(provider, apiKey, customBaseUrl = '', customModelName = '') {
  try {
    const settings = await getSettings();
    await chrome.storage.sync.set({
      ...settings,
      provider: provider,
      apiKey: apiKey,
      customBaseUrl: customBaseUrl,
      customModelName: customModelName
    });
  } catch (error) {
    console.error('保存API密钥失败:', error);
    throw error;
  }
}

/**
 * 获取设置
 * @returns {Promise<Object>} 设置对象
 */
async function getSettings() {
  try {
    const result = await chrome.storage.sync.get([
      'provider', 
      'apiKey', 
      'summaryLength',
      'customBaseUrl',
      'customModelName'
    ]);
    return {
      provider: result.provider || 'custom',
      apiKey: result.apiKey || '${API_KEY}',
      summaryLength: result.summaryLength || 'medium',
      customBaseUrl: result.customBaseUrl || 'https://api.longcat.chat/openai',
      customModelName: result.customModelName || 'LongCat-Flash-Chat'
    };
  } catch (error) {
    console.error('获取设置失败:', error);
    throw error;
  }
}

/**
 * 获取网站列表
 * @returns {Promise<Array>} 网站列表数组
 */
async function getWebsitesList() {
  try {
    const result = await chrome.storage.sync.get(['websites']);
    return result.websites || [];
  } catch (error) {
    console.error('获取网站列表失败:', error);
    throw error;
  }
}

/**
 * 添加网站到列表
 * @param {string} website 要添加的网站URL
 * @returns {Promise<void>}
 */
async function addWebsiteToList(website) {
  try {
    const websites = await getWebsitesList();
    
    // 验证网站URL格式
    try {
      new URL(website);
    } catch (error) {
      throw new Error('无效的网站URL格式');
    }
    
    // 检查网站是否已存在
    if (websites.includes(website)) {
      throw new Error('该网站已存在');
    }
    
    // 添加网站并保存
    websites.push(website);
    await chrome.storage.sync.set({ websites: websites });
  } catch (error) {
    console.error('添加网站失败:', error);
    throw error;
  }
}

/**
 * 从列表中删除网站
 * @param {string} website 要删除的网站URL
 * @returns {Promise<void>}
 */
async function deleteWebsiteFromList(website) {
  try {
    const websites = await getWebsitesList();
    
    // 过滤掉要删除的网站
    const updatedWebsites = websites.filter(w => w !== website);
    
    // 保存更新后的列表
    await chrome.storage.sync.set({ websites: updatedWebsites });
  } catch (error) {
    console.error('删除网站失败:', error);
    throw error;
  }
}

/**
 * 获取黑名单
 * @returns {Promise<Array>} 黑名单数组
 */
async function getBlacklist() {
  try {
    const result = await chrome.storage.sync.get(['blacklist']);
    return result.blacklist || [];
  } catch (error) {
    console.error('获取黑名单失败:', error);
    throw error;
  }
}

/**
 * 添加域名到黑名单
 * @param {string} domain 要添加的域名
 * @returns {Promise<void>}
 */
async function addToBlacklist(domain) {
  try {
    const blacklist = await getBlacklist();
    
    // 验证域名格式
    if (!domain || domain.trim() === '') {
      throw new Error('请输入有效的域名');
    }
    
    // 检查域名是否已存在
    if (blacklist.includes(domain)) {
      throw new Error('该域名已在黑名单中');
    }
    
    // 添加到黑名单并保存
    blacklist.push(domain);
    await chrome.storage.sync.set({ blacklist: blacklist });
  } catch (error) {
    console.error('添加黑名单失败:', error);
    throw error;
  }
}

/**
 * 从黑名单中移除域名
 * @param {string} domain 要移除的域名
 * @returns {Promise<void>}
 */
async function removeFromBlacklist(domain) {
  try {
    const blacklist = await getBlacklist();
    
    // 过滤掉要移除的域名
    const updatedBlacklist = blacklist.filter(d => d !== domain);
    
    // 保存更新后的黑名单
    await chrome.storage.sync.set({ blacklist: updatedBlacklist });
  } catch (error) {
    console.error('从黑名单移除失败:', error);
    throw error;
  }
}

/**
 * 检查域名是否在黑名单中
 * @param {string} url 要检查的URL
 * @returns {Promise<boolean>} 是否在黑名单中
 */
async function isInBlacklist(url) {
  try {
    const blacklist = await getBlacklist();
    
    if (blacklist.length === 0) {
      return false;
    }
    
    // 提取URL的域名
    const urlObj = new URL(url);
    const hostname = urlObj.hostname;
    
    // 检查是否匹配黑名单规则
    for (const pattern of blacklist) {
      // 精确匹配
      if (hostname === pattern) {
        return true;
      }
      
      // 支持通配符匹配 *.example.com
      if (pattern.startsWith('*.')) {
        const domainPattern = pattern.slice(2); // 去掉*.
        if (hostname.endsWith(domainPattern)) {
          return true;
        }
      }
      
      // 支持以指定后缀结尾的匹配
      if (hostname.endsWith('.' + pattern)) {
        return true;
      }
    }
    
    return false;
  } catch (error) {
    console.error('检查黑名单失败:', error);
    return false;
  }
}

/**
 * 初始化插件
 */
function init() {
  console.log('网页内容AI总结插件已启动');
  
  // 初始化监听标签页更新事件
  initTabListener();
}

/**
 * 初始化标签页监听
 * 当用户浏览新网页时，自动将网站添加到已索引列表
 */
function initTabListener() {
  // 使用chrome.webNavigation监听页面加载完成事件
  chrome.webNavigation.onCompleted.addListener(function(details) {
    // 过滤掉frame和Chrome内部页面
    if (details.frameId === 0 && details.url) {
      // 过滤掉Chrome内部页面和扩展页面
      if (!details.url.startsWith('chrome://') && 
          !details.url.startsWith('chrome-extension://') &&
          !details.url.startsWith('about:')) {
        // 自动添加网站到已索引列表
        autoAddWebsite(details.url);
      }
    }
  });
}

/**
 * 自动添加网站到已索引列表
 * @param {string} url 要添加的网站URL
 */
async function autoAddWebsite(url) {
  try {
    // 过滤掉Chrome内部页面和扩展页面
    if (url.startsWith('chrome://') || 
        url.startsWith('chrome-extension://') ||
        url.startsWith('about:')) {
      return;
    }
    
    // 验证网站URL格式
    try {
      new URL(url);
    } catch (error) {
      console.error('无效的网站URL格式:', url);
      return;
    }
    
    // 检查是否在黑名单中
    const blacklisted = await isInBlacklist(url);
    if (blacklisted) {
      console.log('网站在黑名单中，跳过索引:', url);
      return;
    }
    
    // 获取网站列表
    const websites = await getWebsitesList();
    
    // 检查网站是否已存在
    if (websites.includes(url)) {
      return;
    }
    
    // 添加网站并保存
    websites.push(url);
    await chrome.storage.sync.set({ websites: websites });
    console.log('网站已自动添加到索引:', url);
    
  } catch (error) {
    console.error('自动添加网站失败:', error);
  }
}

// 启动插件
init();

// ===============================
// 快照服务模块 - 开始
// ===============================

/**
 * 快照服务模块
 * 负责网页快照的捕获、存储和管理
 */

/**
 * 快照存储管理器
 * 处理快照的本地存储和文件操作
 */
class SnapshotStorage {
  /**
   * 构造函数
   * @param {Object} options 配置选项
   */
  constructor(options = {}) {
    this.savePath = options.savePath || '';
    this.autoSave = options.autoSave || false;
    this.format = options.format || 'mhtml';
    this.maxSnapshots = options.maxSnapshots || 100;
    this.retryAttempts = options.retryAttempts || 3;
    this.retryDelay = options.retryDelay || 1000;
  }

  /**
   * 初始化存储系统
   * @returns {Promise<void>}
   */
  async init() {
    try {
      const result = await chrome.storage.local.get(['snapshotConfig', 'snapshots']);
      
      if (!result.snapshotConfig) {
        await chrome.storage.local.set({
          snapshotConfig: {
            savePath: this.savePath,
            autoSave: this.autoSave,
            format: this.format,
            maxSnapshots: this.maxSnapshots,
            retryAttempts: this.retryAttempts,
            retryDelay: this.retryDelay
          }
        });
      } else {
        Object.assign(this, result.snapshotConfig);
      }
      
      if (!result.snapshots) {
        await chrome.storage.local.set({ snapshots: [] });
      }
      
      console.log('快照存储系统初始化完成');
      return true;
    } catch (error) {
      console.error('初始化快照存储系统失败:', error);
      throw error;
    }
  }

  /**
   * 更新配置
   * @param {Object} config 新配置
   * @returns {Promise<void>}
   */
  async updateConfig(config) {
    try {
      const result = await chrome.storage.local.get(['snapshotConfig']);
      const newConfig = { ...result.snapshotConfig, ...config };
      
      Object.assign(this, newConfig);
      await chrome.storage.local.set({ snapshotConfig: newConfig });
      
      console.log('快照配置已更新:', newConfig);
      return true;
    } catch (error) {
      console.error('更新快照配置失败:', error);
      throw error;
    }
  }

  /**
   * 验证保存路径
   * @param {string} path 路径
   * @returns {Promise<Object>} 验证结果
   */
  async validateSavePath(path) {
    try {
      if (!path || path.trim() === '') {
        return { valid: false, error: '保存路径不能为空' };
      }

      // 防止路径遍历攻击
      const normalizedPath = path.replace(/[\/\\]/g, '/').replace(/\.\.\\/g, '');
      if (normalizedPath.includes('../') || normalizedPath.includes('..\\')) {
        return { valid: false, error: '无效的路径格式' };
      }

      // 检查路径格式
      if (process.platform === 'win32') {
        // Windows路径验证
        if (!/^[a-zA-Z]:[\/\\]/.test(normalizedPath)) {
          return { valid: false, error: '无效的Windows路径格式' };
        }
      } else {
        // Unix/macOS路径验证
        if (!normalizedPath.startsWith('/')) {
          return { valid: false, error: '无效的Unix路径格式' };
        }
      }

      // 验证路径是否可访问（通过尝试创建临时文件）
      // 注意：由于扩展安全限制，我们无法直接验证文件系统权限
      return { valid: true, path: normalizedPath };
    } catch (error) {
      console.error('验证保存路径失败:', error);
      return { valid: false, error: error.message };
    }
  }

  /**
   * 保存快照
   * @param {Object} snapshot 快照数据
   * @returns {Promise<Object>} 保存结果
   */
  async saveSnapshot(snapshot) {
    try {
      const timestamp = Date.now();
      const filename = this.generateFilename(snapshot.url, timestamp);
      
      // 获取快照列表
      const result = await chrome.storage.local.get(['snapshots']);
      let snapshots = result.snapshots || [];
      
      // 如果超过最大数量，删除最旧的快照
      if (snapshots.length >= this.maxSnapshots) {
        snapshots = snapshots.slice(-this.maxSnapshots + 1);
      }
      
      // 创建快照记录
      const snapshotRecord = {
        id: `snapshot_${timestamp}`,
        url: snapshot.url,
        title: snapshot.title,
        filename: filename,
        timestamp: timestamp,
        size: snapshot.content.length,
        format: this.format
      };
      
      // 保存到存储
      snapshots.push(snapshotRecord);
      await chrome.storage.local.set({ snapshots: snapshots });
      
      console.log('快照元数据已保存:', snapshotRecord);
      
      // 触发下载
      const downloadResult = await this.downloadSnapshot(snapshot, filename);
      
      return {
        success: true,
        snapshot: snapshotRecord,
        downloadId: downloadResult?.id
      };
    } catch (error) {
      console.error('保存快照失败:', error);
      throw error;
    }
  }

  /**
   * 生成文件名
   * @param {string} url URL
   * @param {number} timestamp 时间戳
   * @returns {string} 文件名
   */
  generateFilename(url, timestamp) {
    try {
      const urlObj = new URL(url);
      let domain = urlObj.hostname.replace(/[^a-zA-Z0-9]/g, '_');
      let path = urlObj.pathname.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 50);
      
      if (path.endsWith('_')) {
        path = path.slice(0, -1);
      }
      
      const date = new Date(timestamp);
      const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '');
      const timeStr = date.toTimeString().slice(0, 8).replace(/:/g, '');
      
      return `${domain}_${path}_${dateStr}_${timeStr}.${this.format === 'mhtml' ? 'mht' : 'html'}`;
    } catch (error) {
      console.error('生成文件名失败:', error);
      return `snapshot_${timestamp}.mht`;
    }
  }

  /**
   * 下载快照文件
   * @param {Object} snapshot 快照数据
   * @param {string} filename 文件名
   * @returns {Promise<Object>} 下载结果
   */
  async downloadSnapshot(snapshot, filename) {
    try {
      // 创建Blob
      const blob = new Blob([snapshot.content], { 
        type: this.format === 'mhtml' ? 'application/x-mimearchive' : 'text/html' 
      });
      
      // 创建下载选项
      const downloadOptions = {
        url: URL.createObjectURL(blob),
        filename: filename,
        saveAs: false,
        conflictAction: 'uniquify'
      };
      
      // 如果设置了保存路径，添加到文件名
      if (this.savePath) {
        if (process.platform === 'win32') {
          downloadOptions.filename = `${this.savePath}\\${filename}`;
        } else {
          downloadOptions.filename = `${this.savePath}/${filename}`;
        }
      }
      
      // 执行下载
      const downloadId = await chrome.downloads.download(downloadOptions);
      
      // 清理URL对象
      URL.revokeObjectURL(downloadOptions.url);
      
      console.log('快照已下载:', downloadId);
      
      return { id: downloadId, filename: filename };
    } catch (error) {
      console.error('下载快照失败:', error);
      throw error;
    }
  }

  /**
   * 获取快照列表
   * @param {Object} options 过滤选项
   * @returns {Promise<Array>} 快照列表
   */
  async getSnapshots(options = {}) {
    try {
      const result = await chrome.storage.local.get(['snapshots']);
      let snapshots = result.snapshots || [];
      
      // 应用过滤条件
      if (options.url) {
        snapshots = snapshots.filter(s => s.url.includes(options.url));
      }
      
      if (options.startDate) {
        snapshots = snapshots.filter(s => s.timestamp >= new Date(options.startDate).getTime());
      }
      
      if (options.endDate) {
        snapshots = snapshots.filter(s => s.timestamp <= new Date(options.endDate).getTime());
      }
      
      // 排序
      snapshots.sort((a, b) => b.timestamp - a.timestamp);
      
      // 分页
      if (options.offset !== undefined && options.limit !== undefined) {
        snapshots = snapshots.slice(options.offset, options.offset + options.limit);
      }
      
      return snapshots;
    } catch (error) {
      console.error('获取快照列表失败:', error);
      throw error;
    }
  }

  /**
   * 删除快照
   * @param {string} snapshotId 快照ID
   * @returns {Promise<void>}
   */
  async deleteSnapshot(snapshotId) {
    try {
      const result = await chrome.storage.local.get(['snapshots']);
      let snapshots = result.snapshots || [];
      
      const snapshotToDelete = snapshots.find(s => s.id === snapshotId);
      if (!snapshotToDelete) {
        throw new Error('快照不存在');
      }
      
      // 从列表中移除
      snapshots = snapshots.filter(s => s.id !== snapshotId);
      await chrome.storage.local.set({ snapshots: snapshots });
      
      console.log('快照已删除:', snapshotId);
      return true;
    } catch (error) {
      console.error('删除快照失败:', error);
      throw error;
    }
  }

  /**
   * 批量删除快照
   * @param {Array<string>} snapshotIds 快照ID数组
   * @returns {Promise<void>}
   */
  async deleteSnapshots(snapshotIds) {
    try {
      const result = await chrome.storage.local.get(['snapshots']);
      let snapshots = result.snapshots || [];
      
      snapshots = snapshots.filter(s => !snapshotIds.includes(s.id));
      await chrome.storage.local.set({ snapshots: snapshots });
      
      console.log('批量快照删除完成:', snapshotIds.length);
      return true;
    } catch (error) {
      console.error('批量删除快照失败:', error);
      throw error;
    }
  }

  /**
   * 清空所有快照
   * @returns {Promise<void>}
   */
  async clearAllSnapshots() {
    try {
      await chrome.storage.local.set({ snapshots: [] });
      console.log('所有快照已清空');
      return true;
    } catch (error) {
      console.error('清空快照失败:', error);
      throw error;
    }
  }

  /**
   * 获取快照统计信息
   * @returns {Promise<Object>} 统计信息
   */
  async getStats() {
    try {
      const result = await chrome.storage.local.get(['snapshots']);
      const snapshots = result.snapshots || [];
      
      const totalSize = snapshots.reduce((sum, s) => sum + (s.size || 0), 0);
      const domains = {};
      
      snapshots.forEach(s => {
        try {
          const domain = new URL(s.url).hostname;
          domains[domain] = (domains[domain] || 0) + 1;
        } catch (e) {
          // 忽略无效URL
        }
      });
      
      return {
        totalCount: snapshots.length,
        totalSize: totalSize,
        totalSizeFormatted: this.formatBytes(totalSize),
        domainCount: Object.keys(domains).length,
        topDomains: Object.entries(domains)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 10)
          .map(([domain, count]) => ({ domain, count }))
      };
    } catch (error) {
      console.error('获取快照统计失败:', error);
      throw error;
    }
  }

  /**
   * 格式化字节大小
   * @param {number} bytes 字节数
   * @returns {string} 格式化后的大小
   */
  formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }
}

/**
 * 快照捕获器
 * 负责捕获网页快照
 */
class SnapshotCapturer {
  /**
   * 捕获当前标签页的快照
   * @param {number} tabId 标签页ID
   * @returns {Promise<Object>} 快照数据
   */
  async capture(tabId) {
    try {
      // 获取标签页信息
      const tab = await chrome.tabs.get(tabId);
      
      if (!tab || !tab.url) {
        throw new Error('无法获取标签页信息');
      }
      
      // 过滤掉无效的URL
      if (tab.url.startsWith('chrome://') || 
          tab.url.startsWith('chrome-extension://') ||
          tab.url.startsWith('about:')) {
        throw new Error('无法捕获系统页面');
      }
      
      // 使用pageCapture API捕获MHTML
      const mhtmlData = await chrome.pageCapture.saveAsMHTML({ tabId: tabId });
      
      // 转换为字符串
      const content = await this.blobToString(mhtmlData);
      
      return {
        url: tab.url,
        title: tab.title || 'Untitled',
        content: content,
        timestamp: Date.now(),
        tabId: tabId
      };
    } catch (error) {
      console.error('捕获快照失败:', error);
      throw error;
    }
  }

  /**
   * Blob转换为字符串
   * @param {Blob} blob Blob对象
   * @returns {Promise<string>} 字符串内容
   */
  async blobToString(blob) {
    const reader = new FileReader();
    
    return new Promise((resolve, reject) => {
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('读取Blob失败'));
      reader.readAsText(blob);
    });
  }

  /**
   * 手动捕获当前活动标签页
   * @returns {Promise<Object>} 快照数据
   */
  async captureActiveTab() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    
    if (!tab) {
      throw new Error('没有活动标签页');
    }
    
    return this.capture(tab.id);
  }
}

/**
 * 快照管理器
 * 协调存储和捕获操作
 */
class SnapshotManager {
  constructor() {
    this.storage = new SnapshotStorage();
    this.capturer = new SnapshotCapturer();
    this.initialized = false;
    this.listeners = new Set();
  }

  /**
   * 初始化管理器
   * @returns {Promise<void>}
   */
  async init() {
    if (this.initialized) {
      return;
    }
    
    await this.storage.init();
    this.initialized = true;
    
    console.log('快照管理器初始化完成');
  }

  /**
   * 添加状态监听器
   * @param {Function} callback 回调函数
   */
  addListener(callback) {
    this.listeners.add(callback);
  }

  /**
   * 移除状态监听器
   * @param {Function} callback 回调函数
   */
  removeListener(callback) {
    this.listeners.delete(callback);
  }

  /**
   * 通知状态变化
   * @param {Object} status 状态对象
   */
  notify(status) {
    this.listeners.forEach(callback => {
      try {
        callback(status);
      } catch (error) {
        console.error('状态通知失败:', error);
      }
    });
  }

  /**
   * 捕获并保存快照
   * @param {number} tabId 标签页ID（可选，默认当前活动标签页）
   * @returns {Promise<Object>} 保存结果
   */
  async captureAndSave(tabId) {
    try {
      this.notify({ type: 'capturing', message: '正在捕获快照...' });
      
      // 捕获快照
      const snapshot = tabId 
        ? await this.capturer.capture(tabId)
        : await this.capturer.captureActiveTab();
      
      this.notify({ type: 'saving', message: '正在保存快照...' });
      
      // 保存快照
      const result = await this.storage.saveSnapshot(snapshot);
      
      this.notify({ 
        type: 'success', 
        message: '快照保存成功',
        snapshot: result.snapshot
      });
      
      return result;
    } catch (error) {
      this.notify({ 
        type: 'error', 
        message: `快照保存失败: ${error.message}` 
      });
      
      throw error;
    }
  }

  /**
   * 配置快照设置
   * @param {Object} config 配置对象
   * @returns {Promise<void>}
   */
  async configure(config) {
    await this.storage.updateConfig(config);
    this.notify({ type: 'configured', config: config });
  }

  /**
   * 获取配置
   * @returns {Promise<Object>} 配置对象
   */
  async getConfig() {
    // 返回纯配置数据对象，而不是整个storage实例
    return {
      savePath: this.storage.savePath,
      autoSave: this.storage.autoSave,
      format: this.storage.format,
      maxSnapshots: this.storage.maxSnapshots,
      retryAttempts: this.storage.retryAttempts,
      retryDelay: this.storage.retryDelay
    };
  }

  /**
   * 获取快照列表
   * @param {Object} options 过滤选项
   * @returns {Promise<Array>} 快照列表
   */
  async listSnapshots(options = {}) {
    return this.storage.getSnapshots(options);
  }

  /**
   * 删除快照
   * @param {string} snapshotId 快照ID
   * @returns {Promise<void>}
   */
  async deleteSnapshot(snapshotId) {
    return this.storage.deleteSnapshot(snapshotId);
  }

  /**
   * 批量删除快照
   * @param {Array<string>} snapshotIds 快照ID数组
   * @returns {Promise<void>}
   */
  async deleteSnapshots(snapshotIds) {
    return this.storage.deleteSnapshots(snapshotIds);
  }

  /**
   * 清空所有快照
   * @returns {Promise<void>}
   */
  async clearAllSnapshots() {
    return this.storage.clearAllSnapshots();
  }

  /**
   * 获取统计信息
   * @returns {Promise<Object>} 统计信息
   */
  async getStats() {
    return this.storage.getStats();
  }
}

// 导出单例
const snapshotManager = new SnapshotManager();

// 初始化
snapshotManager.init();

// 监听来自其他脚本的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  switch (request.action) {
    case 'captureSnapshot':
      snapshotManager.captureAndSave(request.tabId)
        .then(result => sendResponse({ success: true, result }))
        .catch(error => sendResponse({ success: false, error: error.message }));
      break;
    
    case 'getSnapshotConfig':
      snapshotManager.getConfig()
        .then(config => sendResponse({ success: true, config }))
        .catch(error => sendResponse({ success: false, error: error.message }));
      break;
    
    case 'updateSnapshotConfig':
      snapshotManager.configure(request.config)
        .then(() => sendResponse({ success: true }))
        .catch(error => sendResponse({ success: false, error: error.message }));
      break;
    
    case 'validateSnapshotPath':
      snapshotManager.storage.validateSavePath(request.path)
        .then(result => sendResponse(result))
        .catch(error => sendResponse({ valid: false, error: error.message }));
      break;
    
    case 'getSnapshots':
      snapshotManager.listSnapshots(request.options)
        .then(snapshots => sendResponse({ success: true, snapshots }))
        .catch(error => sendResponse({ success: false, error: error.message }));
      break;
    
    case 'deleteSnapshot':
      snapshotManager.deleteSnapshot(request.snapshotId)
        .then(() => sendResponse({ success: true }))
        .catch(error => sendResponse({ success: false, error: error.message }));
      break;
    
    case 'clearSnapshots':
      snapshotManager.clearAllSnapshots()
        .then(() => sendResponse({ success: true }))
        .catch(error => sendResponse({ success: false, error: error.message }));
      break;
    
    case 'getSnapshotStats':
      snapshotManager.getStats()
        .then(stats => sendResponse({ success: true, stats }))
        .catch(error => sendResponse({ success: false, error: error.message }));
      break;
    
    default:
      return false; // 不处理的消息，保持原有逻辑
  }
  
  return true;
});

// 监听标签页更新事件，实现自动保存
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    try {
      const config = await snapshotManager.getConfig();
      
      // 检查是否启用自动保存
      if (config.autoSave) {
        // 检查是否在黑名单中
        const isBlacklisted = await isInBlacklist(tab.url);
        
        if (!isBlacklisted) {
          await snapshotManager.captureAndSave(tabId);
        }
      }
    } catch (error) {
      console.error('自动保存快照失败:', error);
    }
  }
});

console.log('快照服务模块已加载');

// ===============================
// 快照服务模块 - 结束
// ===============================
