/*
 * 首页路由配置
 * 以后增删或修改首页卡片，只需要改这个文件，不用动 index.html。
 *
 * window.SITE_ROUTES：数组，每一项是首页的一个分区
 *   section  分区标题（显示在卡片上方）
 *   items    分区下的卡片列表，每张卡片支持以下字段：
 *     title     卡片标题
 *     badge     右上角小标签的文字
 *     badgeOn   true = 深色高亮标签，false 或省略 = 浅色标签
 *     desc      卡片说明文字
 *     url       点击卡片跳转的链接
 *     urlText   卡片底部显示的链接文字（可选，省略时自动去掉 url 的 https:// 或 http://）
 *     disabled  true = 卡片置灰且不可点击（可选，用于筹备中/未上线）
 */
window.SITE_ROUTES = [
  {
    section: '工具',
    items: [
      {
        title: '龙头竞价量化',
        badge: '已上线',
        badgeOn: true,
        desc: '集合竞价七因子评分与核心池，每天 9:26 固定竞价快照，可查历史日期。',
        url: 'https://auction.tlstock.com',
        urlText: 'auction.tlstock.com'
      },
      {
        title: '每日复盘',
        badge: '筹备中',
        badgeOn: false,
        desc: '连板天梯、重点题材与公式选股。先在 Notion 里跑稳，再决定要不要上网页。',
        url: 'https://recap.tlstock.com',
        urlText: 'recap.tlstock.com',
        disabled: true
      },
      {
        title: '实时财经快讯',
        badge: '已上线',
        badgeOn: true,
        desc: '三路 7×24 实时快讯，重要标红，60 秒自动轮询，每日归档。',
        url: 'https://news.tlstock.com',
        urlText: 'news.tlstock.com'
      }
    ]
  },
  {
    section: '阅读与项目',
    items: [
      {
        title: '缠中说禅',
        badge: '部署中',
        badgeOn: false,
        desc: '缠论原文与推荐阅读整理，慢慢看，不赶进度。',
        url: 'https://chan.tlstock.com',
        urlText: 'chan.tlstock.com'
      },
      {
        title: 'GitHub',
        badge: 'tal007',
        badgeOn: true,
        desc: '自己写的小工具和项目都在这里，包括这个主页。',
        url: 'https://github.com/tal007',
        urlText: 'github.com/tal007'
      }
    ]
  }
];
