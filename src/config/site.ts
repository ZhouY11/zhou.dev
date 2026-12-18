export interface SiteNavItem {
  label: string;
  href: string;
  sectionId?: string;
}

export interface PageSubNavItem {
  label: string;
  href: string;
  count?: number;
  active?: boolean;
}

export const siteConfig = {
  name: 'Zhou',

  brand: 'Zhou.',

  author: 'Zhou',

  title: 'Zhou | Frontend Engineer',

  role: 'Frontend Engineer · AI Builder',

  description: '长期专注前端架构、工程化与性能优化， 目前也在持续探索 AI Agent 的工程实践。',

  locale: 'zh-CN',

  nav: [
    {
      label: '首页',
      href: '/',
    },
    {
      label: '项目',
      href: '/projects/',
    },
    {
      label: '博客',
      href: '/blog/',
    },
    {
      label: '关于',
      href: '/about/',
    },
  ] satisfies readonly SiteNavItem[],

  homeNav: [
    {
      label: '首页',
      href: '#hero',
      sectionId: 'hero',
    },
    {
      label: '项目',
      href: '#projects',
      sectionId: 'projects',
    },
    {
      label: '博客',
      href: '#posts',
      sectionId: 'posts',
    },
    {
      label: '关于',
      href: '#about',
      sectionId: 'about',
    },
  ] satisfies readonly SiteNavItem[],

  blogSubNav: [
    {
      label: '全部文章',
      href: '/blog/',
    },
    {
      label: '标签',
      href: '/blog/tags/',
    },
    {
      label: '系列',
      href: '/blog/series/',
    },
  ] satisfies readonly PageSubNavItem[],

  links: {
    website: 'https://zhoudev.com/',
    github: 'https://github.com/ZhouY11',
    rss: 'https://zhoudev.com/rss.xml',
  },

  icp: {
    miit: '浙ICP备2026070646号-1',
    miitUrl: 'https://beian.miit.gov.cn/',
    police: '浙公网安备33011002020479号',
    policeUrl: 'https://beian.mps.gov.cn/#/query/webSearch?code=33011002020479',
  },
} as const;
