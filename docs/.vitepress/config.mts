import { defineConfig } from 'vitepress'

// https://vitepress.dev/reference/site-config
export default defineConfig({
  title: "Shuhaib N C",
  description: "Personal Notes",
  cleanUrls: true,
  base: "/",
  sitemap: {
    hostname: 'https://shuhaibnc.github.io'
  },
  head: [
    // Theme init first: applies a saved theme before first paint (no flash).
    ['script', { src: '/theme-init.js' }],
    ['meta', { name: 'theme-color', content: '#7bc5e4' }],
    ['meta', { name: 'og:type', content: 'website' }],
    ['meta', { name: 'og:locale', content: 'en' }],
    ['link', { rel: 'icon', href: '/icon.png' }],
    // PWA
    ['link', { rel: 'icon', href: '/icon.png', type: 'image/svg+xml' }],
    ['link', { rel: 'alternate icon', href: '/icon.png' }],
    ['link', { rel: 'mask-icon', href: '/icon.png', color: '#7bc5e4' }],
    ['meta', { name: 'keywords', content: "ShuhaibNC Shuhaib N C" }],
    ['meta', { name: 'description', content : 'Personal website of Shuhaib NC. Cybersecurity, Linux, digital forensics, and technical experiments.'}],
    ['link', { rel: 'apple-touch-icon', href: '/icon.png', sizes: '192x192' }],
    ['script', { src: '/desert-banner.js', defer: '' }],
    ['script', { src: '/portfolio-pill.js', defer: '' }]],
  themeConfig: {
    // https://vitepress.dev/reference/default-theme-config
    search: {
  provider: 'local',
  options: {
    detailedView: true,
    translations: {
      button: {
        buttonText: 'Search Docs',
        buttonAriaLabel: 'Search'
      },
      modal: {
        noResultsText: 'No results found',
        resetButtonTitle: 'Clear search',
        footer: {
          selectText: 'to select',
          navigateText: 'to navigate',
          closeText: 'to close'
        }
      }
    }
  }
},

    nav: [
      { text: 'Portfolio', link: '/portfolio', target: '_blank' },
      
    ],

    footer: {
      message: `Made by ShuhaibNC with ❤️`,
      copyright:
        `© ${new Date().getFullYear()}, 2019`
    },
    

    sidebar: [
      {
        text: 'Sections',
        items: [
          { text: '🧑🏻‍💻 Programming', link: '/coding',
           },
          { text: '🌠 Science', link: '/science' },
          { text: '🎬 Movies', link: '/movies' },
          { text: '📝 Notes', link: '/notes'},
        ]
      }
    ],

    socialLinks: [
      { icon: 'github', link: 'https://github.com/ShuhaibNC' },
      { icon: 'telegram', link: 'https://t.me/ShuhaibNC' }
    ],
     logo: {
      src: '/icon.png',
      alt: 'ShuhaibNC',
    },
  }
})
