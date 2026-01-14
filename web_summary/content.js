/**
 * 网页内容提取脚本
 * 负责从当前网页中提取标题和主要内容，过滤广告和无关元素
 */

// 监听来自background.js的消息
chrome.runtime.onMessage.addListener(function(request, sender, sendResponse) {
  if (request.action === 'extractContent') {
    // 提取网页内容
    const content = extractWebContent();
    // 发送提取的内容给background.js
    sendResponse(content);
  }
  // 保持消息通道开放，直到sendResponse被调用
  return true;
});

/**
 * 提取网页主要内容
 * @returns {Object} 包含标题和内容的对象
 */
function extractWebContent() {
  // 提取网页标题
  const title = document.title || '';
  
  // 提取正文内容
  const content = extractMainContent();
  
  // 提取描述信息（如果存在）
  let description = '';
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) {
    description = metaDesc.getAttribute('content') || '';
  }
  
  return {
    title: title,
    content: content,
    description: description,
    url: window.location.href
  };
}

/**
 * 提取网页主要正文内容
 * @returns {string} 提取的正文内容
 */
function extractMainContent() {
  // 常见的正文容器选择器
  const contentSelectors = [
    'article',
    '.article',
    '.content',
    '.main-content',
    '#main-content',
    '.post',
    '.entry-content',
    '.article-body',
    '.main',
    '#main',
    '.container'
  ];
  
  let mainContent = null;
  
  // 尝试使用常见选择器查找正文
  for (const selector of contentSelectors) {
    const element = document.querySelector(selector);
    if (element && element.textContent.trim().length > 100) {
      mainContent = element;
      break;
    }
  }
  
  // 如果没有找到合适的容器，使用body作为备选
  if (!mainContent) {
    mainContent = document.body;
  }
  
  // 克隆元素，避免修改原始DOM
  const clonedContent = mainContent.cloneNode(true);
  
  // 过滤掉无关元素
  removeIrrelevantElements(clonedContent);
  
  // 提取文本内容
  let textContent = clonedContent.textContent || '';
  
  // 清理文本内容
  textContent = cleanTextContent(textContent);
  
  // 限制内容长度，避免API调用成本过高
  const maxLength = 10000; // 根据AI API的限制调整
  if (textContent.length > maxLength) {
    textContent = textContent.substring(0, maxLength) + '...';
  }
  
  return textContent;
}

/**
 * 移除无关元素
 * @param {HTMLElement} element 要处理的DOM元素
 */
function removeIrrelevantElements(element) {
  // 需要移除的元素选择器
  const irrelevantSelectors = [
    'script',
    'style',
    'noscript',
    'iframe',
    'nav',
    '.nav',
    '.navigation',
    '#navigation',
    '.header',
    '#header',
    '.footer',
    '#footer',
    '.sidebar',
    '#sidebar',
    '.aside',
    '.widget',
    '.ad',
    '.advertisement',
    '[class*="ad-"]',
    '[id*="ad-"]',
    '.banner',
    '.popup',
    '.modal',
    '.share',
    '.social',
    '.comment',
    '.comments',
    '#comments',
    '.related',
    '.recommended',
    '.pagination',
    '.breadcrumb',
    '.toc',
    '.table-of-contents',
    '.menu',
    '.login',
    '.register',
    '.search',
    '.toolbar'
  ];
  
  // 移除所有匹配的元素
  irrelevantSelectors.forEach(selector => {
    const elements = element.querySelectorAll(selector);
    elements.forEach(el => {
      el.remove();
    });
  });
}

/**
 * 清理文本内容
 * @param {string} text 原始文本内容
 * @returns {string} 清理后的文本内容
 */
function cleanTextContent(text) {
  return text
    // 移除多余的空白字符
    .replace(/\s+/g, ' ')
    // 移除首尾空白
    .trim()
    // 移除连续的标点符号
    .replace(/[.,?!;:]{2,}/g, match => match[0])
    // 确保每个句子以大写字母开头（简单处理）
    .replace(/(^|[.!?]\s+)([a-z])/g, (match, p1, p2) => p1 + p2.toUpperCase());
}

// 监听页面加载完成事件，自动提取内容（可选）
// window.addEventListener('load', function() {
//   // 可以在这里添加自动提取逻辑
//   // 例如：延迟几秒后自动提取内容
// });
