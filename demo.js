const siteBrands = new Map([
  ...'github.com figma.com claude.ai notion.so notion.com dribbble.com vercel.com linear.app tailwindcss.com unsplash.com react.dev youtube.com spotify.com obsidian.md docker.com pinterest.com coursera.org medium.com framer.com gitlab.com behance.net stackoverflow.com wikipedia.org discord.com bilibili.com producthunt.com huggingface.co'.split(' ').map(site => [site, site.split('.')[0]]),
  ['developer.mozilla.org','mdnwebdocs'], ['vuejs.org','vuedotjs'], ['typescriptlang.org','typescript']
]);

function demoTree(items) {
  function branch(id, title, children = []) {
    return { id, title, children: [...items.filter(item => item.parentId === id), ...children] };
  }
  return [branch('bar', '书签栏', [branch('work', '工作', [branch('tools', '工具箱')])]), branch('other', '其他书签')];
}

function demoLibrary() {
  const examples = [
    ['GitHub', 'github.com', '全球最大的开源代码托管平台，与开发者一起构建和分享项目。', 0, '开发,开源,代码托管', true],
    ['Figma', 'figma.com', '多人实时协作的在线设计工具，用于界面设计与交互原型制作。', 1, '设计,UI/UX,协作', true],
    ['Claude', 'claude.ai', 'Anthropic 推出的 AI 助手，擅长长文本分析、写作与编程。', 2, 'AI,大语言模型,助手'],
    ['Notion', 'notion.so', '集笔记、文档和项目管理于一体的个人与团队工作空间。', 3, '效率,笔记,知识管理'],
    ['Dribbble', 'dribbble.com', '发现全球优秀设计师的创意作品，收集界面与视觉设计灵感。', 1, '设计,灵感,社区', true],
    ['Vercel', 'vercel.com', '为前端开发者打造的云平台，快速构建、预览与部署网站。', 0, '开发,前端,部署'],
    ['Linear', 'linear.app', '为产品团队打造的项目管理工具，跟踪问题与规划开发进度。', 3, '效率,项目管理,协作'],
    ['Tailwind CSS', 'tailwindcss.com', '实用类优先的 CSS 框架，快速构建现代响应式界面。', 0, '开发,CSS,前端', true],
    ['Unsplash', 'unsplash.com', '来自世界各地摄影师的高质量免费图片素材库。', 1, '摄影,素材,灵感'],
    ['React', 'react.dev', '用于构建 Web 和原生用户界面的 JavaScript 库。', 0, '开发,前端,框架'],
    ['YouTube', 'youtube.com', '观看、分享视频，订阅感兴趣的创作者。', 5, '视频,娱乐'],
    ['Spotify', 'spotify.com', '发现新音乐、歌单和播客。', 5, '音乐,播客'],
    ['Obsidian', 'obsidian.md', '通过双向链接建立自己的知识库。', 3, '笔记,知识管理'],
    ['Docker', 'docker.com', '容器应用开发与部署平台。', 0, '开发,容器'],
    ['Pinterest', 'pinterest.com', '探索与收藏感兴趣的图片。', 1, '灵感,图片'],
    ['Coursera', 'coursera.org', '来自全球高校的专业课程。', 4, '课程,学习'],
    ['Medium', 'medium.com', '阅读全球创作者的文章与观点。', 4, '阅读,社区'],
    ['Framer', 'framer.com', '设计并发布交互式网站。', 1, '设计,建站'],
    ['GitLab', 'gitlab.com', '团队代码协作与持续集成平台。', 0, '开发,协作'],
    ['Behance', 'behance.net', '在线设计作品集与创意社区。', 1, '设计,社区'],
    ['Stack Overflow', 'stackoverflow.com', '程序员技术问答社区。', 0, '开发,问答'],
    ['Wikipedia', 'wikipedia.org', '自由的在线百科全书。', 4, '百科,学习'],
    ['Discord', 'discord.com', '社区交流、语音和即时消息。', 5, '社区,聊天'],
    ['哔哩哔哩', 'bilibili.com', '视频创作与兴趣社区。', 5, '视频,社区'],
    ['Vue.js', 'vuejs.org', '渐进式 JavaScript 框架。', 0, '前端,框架'],
    ['TypeScript', 'typescriptlang.org', '为 JavaScript 添加静态类型。', 0, '开发,编程'],
    ['Product Hunt', 'producthunt.com', '发现和分享新产品。'],
    ['MDN Web Docs', 'developer.mozilla.org', 'Web 开发文档和技术教程。'],
    ['Hugging Face', 'huggingface.co', '开源机器学习模型与数据集。'],
    ['GitHub 首页', 'github.com', '代码托管与开源项目。'],
    ['设计工具 Figma', 'figma.com', '在线界面设计工具。'],
    ['Claude AI', 'claude.ai', 'AI 对话助手。']
  ];
  const meta = {};
  const demo = examples.map(([title, site, note, category, labels = '', star = false], index) => {
    const id = String(index + 1);
    meta[id] = { note, category: Core.categories[category] || '', tags: Core.tags(labels), star };
    const parentId = ['bar', 'work', 'tools', 'other'][index % 4];
    return { id, title, url: `https://${site}/`, parentId, dateAdded: Date.now() - index * 43200000 };
  });
  return { meta, demo };
}
