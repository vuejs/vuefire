import type { DefaultTheme } from 'vitepress'
import { headDescription } from './meta'

/**
 * Interface text for every language of the site. Translated pages live in
 * `docs/<key>/` and mirror the English paths. The API reference is generated
 * from the source code and stays in English.
 */
export interface Strings {
  label: string
  lang: string
  ogLocale: string
  description: string
  nav: {
    guide: string
    api: string
    releaseNotes: string
    contributing: string
  }
  groups: { guide: string; cookbook: string; api: string }
  /** Sidebar text, keyed by the English link. */
  pages: Record<PageLink, string>
  theme: {
    editLink: string
    lastUpdated: string
    footerMessage: string
    footerCopyright: string
    outline: string
    prev: string
    next: string
    returnToTop: string
    sidebarMenu: string
    darkMode: string
    lightModeTitle: string
    darkModeTitle: string
    langMenu: string
    skipToContent: string
    notFoundTitle: string
    notFoundQuote: string
    notFoundLink: string
  }
  examples: { label: string; database: string; firestore: string }
  search: { button: string; placeholder: string }
  searchModal?: NonNullable<
    DefaultTheme.AlgoliaSearchOptions['translations']
  >['modal']
  markdown: {
    copy: string
    copying: string
    copied: string
    view: string
    error: string
  }
}

export const guidePages = [
  '/guide/',
  '/guide/getting-started',
  '/guide/realtime-data',
  '/guide/querying',
  '/guide/writing-data',
  '/guide/auth',
  '/guide/storage',
  '/guide/app-check',
  '/guide/other-firebase-services',
  '/guide/ssr',
  '/guide/options-api-realtime-data',
  '/guide/global-options',
  '/guide/troubleshooting',
  '/guide/upgrading',
] as const

export const nuxtPages = [
  '/nuxt/getting-started',
  '/nuxt/configuration',
  '/nuxt/realtime-data',
  '/nuxt/auth',
  '/nuxt/storage',
  '/nuxt/app-check',
  '/nuxt/ssr',
  '/nuxt/emulators',
  '/nuxt/environment-variables',
  '/nuxt/deployment',
  '/nuxt/upgrading',
] as const

export const cookbookPages = [
  '/cookbook/',
  '/cookbook/prototyping',
  '/cookbook/loading-state',
  '/cookbook/rtdb-and-firestore',
  '/cookbook/vuex',
  '/cookbook/migration-v2-v3',
  '/cookbook/subscriptions-external',
] as const

export type PageLink =
  | (typeof guidePages)[number]
  | (typeof nuxtPages)[number]
  | (typeof cookbookPages)[number]
  | '/api/'

const en: Strings = {
  examples: {
    label: 'Example database',
    database: 'Realtime Database example',
    firestore: 'Firestore example',
  },
  label: 'English',
  lang: 'en',
  ogLocale: 'en_US',
  description: headDescription,
  nav: {
    guide: 'Guide',
    api: 'API',
    releaseNotes: 'Release Notes',
    contributing: 'Contributing',
  },
  groups: { guide: 'Guide', cookbook: 'Cookbook', api: 'API Reference' },
  pages: {
    '/guide/': 'Why VueFire',
    '/guide/getting-started': 'Getting Started',
    '/guide/realtime-data': 'Realtime Data',
    '/guide/querying': 'Querying Data',
    '/guide/writing-data': 'Writing Data',
    '/guide/auth': 'Authentication',
    '/guide/storage': 'Storage',
    '/guide/app-check': 'App Check',
    '/guide/other-firebase-services': 'Other Firebase Services',
    '/guide/ssr': 'SSR',
    '/guide/options-api-realtime-data': 'Options API',
    '/guide/global-options': 'Global Options',
    '/guide/troubleshooting': 'Troubleshooting',
    '/guide/upgrading': 'Upgrade to 3.3',
    '/nuxt/getting-started': 'Getting Started',
    '/nuxt/configuration': 'Module Configuration',
    '/nuxt/realtime-data': 'Realtime Data',
    '/nuxt/auth': 'Authentication',
    '/nuxt/storage': 'Cloud Storage',
    '/nuxt/app-check': 'App Check',
    '/nuxt/ssr': 'Server-Side Rendering',
    '/nuxt/emulators': 'Local Emulators',
    '/nuxt/environment-variables': 'Environment Variables',
    '/nuxt/deployment': 'Deployment',
    '/nuxt/upgrading': 'Upgrade to 1.2',
    '/cookbook/': 'Cookbook Index',
    '/cookbook/prototyping': 'Local Emulators with Vue',
    '/cookbook/loading-state': 'Loading and Errors',
    '/cookbook/rtdb-and-firestore': 'Using Both Databases',
    '/cookbook/vuex': 'Vuex',
    '/cookbook/migration-v2-v3': 'Migration from VueFire 2',
    '/cookbook/subscriptions-external': 'Pinia and Existing Refs',
    '/api/': 'Package List',
  },
  theme: {
    editLink: 'Suggest changes to this page',
    lastUpdated: 'Last updated',
    footerMessage: 'Released under the MIT License.',
    footerCopyright:
      'Copyright © 2016-present Eduardo San Martin Morote and VueFire contributors',
    outline: 'On this page',
    prev: 'Previous page',
    next: 'Next page',
    returnToTop: 'Return to top',
    sidebarMenu: 'Menu',
    darkMode: 'Appearance',
    lightModeTitle: 'Switch to light theme',
    darkModeTitle: 'Switch to dark theme',
    langMenu: 'Change language',
    skipToContent: 'Skip to content',
    notFoundTitle: 'PAGE NOT FOUND',
    notFoundQuote:
      "But if you don't change your direction, and if you keep looking, you may end up where you are heading.",
    notFoundLink: 'Take me home',
  },
  search: { button: 'Search', placeholder: 'Search docs' },
  markdown: {
    copy: 'Copy Markdown',
    copying: 'Copying…',
    copied: 'Copied!',
    view: 'View Markdown',
    error:
      'Couldn’t copy this page. Open View Markdown to copy the text manually.',
  },
}

const de: Strings = {
  searchModal: {
    searchBox: {
      resetButtonTitle: 'Suche leeren',
      cancelButtonText: 'Abbrechen',
      resetButtonAriaLabel: 'Suche leeren',
      cancelButtonAriaLabel: 'Abbrechen',
    },
    footer: {
      selectText: 'Auswählen',
      selectKeyAriaLabel: 'Eingabetaste',
      navigateText: 'Navigieren',
      navigateUpKeyAriaLabel: 'Pfeil nach oben',
      navigateDownKeyAriaLabel: 'Pfeil nach unten',
      closeText: 'Schließen',
      closeKeyAriaLabel: 'Escape-Taste',
      searchByText: 'Suche mit',
    },
    errorScreen: {
      titleText: 'Keine Ergebnisse verfügbar',
      helpText: 'Überprüfe deine Internetverbindung.',
    },
    startScreen: {
      recentSearchesTitle: 'Letzte Suchanfragen',
      noRecentSearchesText: 'Keine letzten Suchanfragen',
      saveRecentSearchButtonTitle: 'Suchanfrage speichern',
      removeRecentSearchButtonTitle: 'Suchanfrage entfernen',
      favoriteSearchesTitle: 'Favoriten',
      removeFavoriteSearchButtonTitle: 'Aus Favoriten entfernen',
    },
    noResultsScreen: {
      noResultsText: 'Keine Ergebnisse für',
      suggestedQueryText: 'Versuche es mit',
      reportMissingResultsText: 'Fehlt etwas?',
      reportMissingResultsLinkText: 'Fehlendes Ergebnis melden',
    },
  },
  examples: {
    label: 'Datenbank für das Beispiel',
    database: 'Beispiel für Realtime Database',
    firestore: 'Beispiel für Firestore',
  },
  label: 'Deutsch',
  lang: 'de',
  ogLocale: 'de_DE',
  description:
    'Mit VueFire, den offiziellen Firebase-Bindings für Vue.js, synchronisierst du Daten aus Firestore und der Realtime Database, verwaltest Anmeldungen und lädst Dateien in Vue und Nuxt hoch.',
  nav: {
    guide: 'Leitfaden',
    api: 'API',
    releaseNotes: 'Versionshinweise',
    contributing: 'Mitwirken',
  },
  groups: { guide: 'Leitfaden', cookbook: 'Kochbuch', api: 'API-Referenz' },
  pages: {
    '/guide/': 'Warum VueFire',
    '/guide/getting-started': 'Erste Schritte',
    '/guide/realtime-data': 'Echtzeitdaten',
    '/guide/querying': 'Daten abfragen',
    '/guide/writing-data': 'Daten schreiben',
    '/guide/auth': 'Authentifizierung',
    '/guide/storage': 'Storage',
    '/guide/app-check': 'App Check',
    '/guide/other-firebase-services': 'Weitere Firebase-Dienste',
    '/guide/ssr': 'SSR',
    '/guide/options-api-realtime-data': 'Options API',
    '/guide/global-options': 'Globale Optionen',
    '/guide/troubleshooting': 'Fehlerbehebung',
    '/guide/upgrading': 'Upgrade auf 3.3',
    '/nuxt/getting-started': 'Erste Schritte',
    '/nuxt/configuration': 'Modulkonfiguration',
    '/nuxt/realtime-data': 'Echtzeitdaten',
    '/nuxt/auth': 'Authentifizierung',
    '/nuxt/storage': 'Cloud Storage',
    '/nuxt/app-check': 'App Check',
    '/nuxt/ssr': 'Serverseitiges Rendering',
    '/nuxt/emulators': 'Lokale Emulatoren',
    '/nuxt/environment-variables': 'Umgebungsvariablen',
    '/nuxt/deployment': 'Deployment',
    '/nuxt/upgrading': 'Upgrade auf 1.2',
    '/cookbook/': 'Übersicht',
    '/cookbook/prototyping': 'Lokale Emulatoren mit Vue',
    '/cookbook/loading-state': 'Laden und Fehler',
    '/cookbook/rtdb-and-firestore': 'Beide Datenbanken nutzen',
    '/cookbook/vuex': 'Vuex',
    '/cookbook/migration-v2-v3': 'Migration von VueFire 2',
    '/cookbook/subscriptions-external': 'Pinia und bestehende Refs',
    '/api/': 'Paketliste',
  },
  theme: {
    editLink: 'Änderungen an dieser Seite vorschlagen',
    lastUpdated: 'Zuletzt aktualisiert',
    footerMessage: 'Veröffentlicht unter der MIT-Lizenz.',
    footerCopyright:
      'Copyright © 2016–heute Eduardo San Martin Morote und VueFire-Mitwirkende',
    outline: 'Auf dieser Seite',
    prev: 'Vorherige Seite',
    next: 'Nächste Seite',
    returnToTop: 'Nach oben',
    sidebarMenu: 'Menü',
    darkMode: 'Darstellung',
    lightModeTitle: 'Zum hellen Design wechseln',
    darkModeTitle: 'Zum dunklen Design wechseln',
    langMenu: 'Sprache ändern',
    skipToContent: 'Zum Inhalt springen',
    notFoundTitle: 'SEITE NICHT GEFUNDEN',
    notFoundQuote: 'Diese Seite gibt es nicht oder sie wurde verschoben.',
    notFoundLink: 'Zur Startseite',
  },
  search: { button: 'Suchen', placeholder: 'Dokumentation durchsuchen' },
  markdown: {
    copy: 'Markdown kopieren',
    copying: 'Wird kopiert…',
    copied: 'Kopiert!',
    view: 'Markdown ansehen',
    error:
      'Die Seite konnte nicht kopiert werden. Öffne „Markdown ansehen“, um den Text manuell zu kopieren.',
  },
}

const fr: Strings = {
  searchModal: {
    searchBox: {
      resetButtonTitle: 'Effacer la recherche',
      cancelButtonText: 'Annuler',
      resetButtonAriaLabel: 'Effacer la recherche',
      cancelButtonAriaLabel: 'Annuler',
    },
    footer: {
      selectText: 'Sélectionner',
      selectKeyAriaLabel: 'Touche Entrée',
      navigateText: 'Naviguer',
      navigateUpKeyAriaLabel: 'Flèche vers le haut',
      navigateDownKeyAriaLabel: 'Flèche vers le bas',
      closeText: 'Fermer',
      closeKeyAriaLabel: 'Touche Échap',
      searchByText: 'Recherche avec',
    },
    errorScreen: {
      titleText: 'Résultats indisponibles',
      helpText: 'Vérifiez votre connexion Internet.',
    },
    startScreen: {
      recentSearchesTitle: 'Recherches récentes',
      noRecentSearchesText: 'Aucune recherche récente',
      saveRecentSearchButtonTitle: 'Enregistrer cette recherche',
      removeRecentSearchButtonTitle: 'Supprimer cette recherche',
      favoriteSearchesTitle: 'Favoris',
      removeFavoriteSearchButtonTitle: 'Retirer des favoris',
    },
    noResultsScreen: {
      noResultsText: 'Aucun résultat pour',
      suggestedQueryText: 'Essayez plutôt',
      reportMissingResultsText: 'Vous ne trouvez pas ce que vous cherchez ?',
      reportMissingResultsLinkText: 'Signaler un résultat manquant',
    },
  },
  examples: {
    label: 'Base de données de l’exemple',
    database: 'Exemple avec Realtime Database',
    firestore: 'Exemple avec Firestore',
  },
  label: 'Français',
  lang: 'fr',
  ogLocale: 'fr_FR',
  description:
    'Utilisez VueFire, les liaisons Firebase officielles pour Vue.js, pour synchroniser les données Firestore et Realtime Database, gérer la connexion et téléverser des fichiers dans Vue et Nuxt.',
  nav: {
    guide: 'Guide',
    api: 'API',
    releaseNotes: 'Notes de version',
    contributing: 'Contribuer',
  },
  groups: { guide: 'Guide', cookbook: 'Recettes', api: 'Référence de l’API' },
  pages: {
    '/guide/': 'Pourquoi VueFire',
    '/guide/getting-started': 'Premiers pas',
    '/guide/realtime-data': 'Données en temps réel',
    '/guide/querying': 'Interroger les données',
    '/guide/writing-data': 'Écrire des données',
    '/guide/auth': 'Authentification',
    '/guide/storage': 'Storage',
    '/guide/app-check': 'App Check',
    '/guide/other-firebase-services': 'Autres services Firebase',
    '/guide/ssr': 'SSR',
    '/guide/options-api-realtime-data': 'Options API',
    '/guide/global-options': 'Options globales',
    '/guide/troubleshooting': 'Dépannage',
    '/guide/upgrading': 'Passer à la 3.3',
    '/nuxt/getting-started': 'Premiers pas',
    '/nuxt/configuration': 'Configuration du module',
    '/nuxt/realtime-data': 'Données en temps réel',
    '/nuxt/auth': 'Authentification',
    '/nuxt/storage': 'Cloud Storage',
    '/nuxt/app-check': 'App Check',
    '/nuxt/ssr': 'Rendu côté serveur',
    '/nuxt/emulators': 'Émulateurs locaux',
    '/nuxt/environment-variables': 'Variables d’environnement',
    '/nuxt/deployment': 'Déploiement',
    '/nuxt/upgrading': 'Passer à la 1.2',
    '/cookbook/': 'Sommaire',
    '/cookbook/prototyping': 'Émulateurs locaux avec Vue',
    '/cookbook/loading-state': 'Chargement et erreurs',
    '/cookbook/rtdb-and-firestore': 'Utiliser les deux bases de données',
    '/cookbook/vuex': 'Vuex',
    '/cookbook/migration-v2-v3': 'Migrer depuis VueFire 2',
    '/cookbook/subscriptions-external': 'Pinia et refs existantes',
    '/api/': 'Liste des paquets',
  },
  theme: {
    editLink: 'Suggérer des modifications pour cette page',
    lastUpdated: 'Dernière mise à jour',
    footerMessage: 'Publié sous licence MIT.',
    footerCopyright:
      'Copyright © 2016-aujourd’hui Eduardo San Martin Morote et les contributeurs de VueFire',
    outline: 'Sur cette page',
    prev: 'Page précédente',
    next: 'Page suivante',
    returnToTop: 'Retour en haut',
    sidebarMenu: 'Menu',
    darkMode: 'Apparence',
    lightModeTitle: 'Passer au thème clair',
    darkModeTitle: 'Passer au thème sombre',
    langMenu: 'Changer de langue',
    skipToContent: 'Aller au contenu',
    notFoundTitle: 'PAGE INTROUVABLE',
    notFoundQuote: 'Cette page n’existe pas ou a été déplacée.',
    notFoundLink: 'Retour à l’accueil',
  },
  search: {
    button: 'Rechercher',
    placeholder: 'Rechercher dans la documentation',
  },
  markdown: {
    copy: 'Copier le Markdown',
    copying: 'Copie…',
    copied: 'Copié !',
    view: 'Voir le Markdown',
    error:
      'Impossible de copier cette page. Ouvrez « Voir le Markdown » pour copier le texte manuellement.',
  },
}

const zh: Strings = {
  searchModal: {
    searchBox: {
      resetButtonTitle: '清空搜索',
      cancelButtonText: '取消',
      resetButtonAriaLabel: '清空搜索',
      cancelButtonAriaLabel: '取消',
    },
    footer: {
      selectText: '选择',
      selectKeyAriaLabel: '回车键',
      navigateText: '导航',
      navigateUpKeyAriaLabel: '向上键',
      navigateDownKeyAriaLabel: '向下键',
      closeText: '关闭',
      closeKeyAriaLabel: '退出键',
      searchByText: '搜索服务提供方',
    },
    errorScreen: {
      titleText: '无法获取搜索结果',
      helpText: '请检查网络连接。',
    },
    startScreen: {
      recentSearchesTitle: '最近搜索',
      noRecentSearchesText: '暂无搜索记录',
      saveRecentSearchButtonTitle: '保存这条搜索记录',
      removeRecentSearchButtonTitle: '删除这条搜索记录',
      favoriteSearchesTitle: '收藏的搜索',
      removeFavoriteSearchButtonTitle: '取消收藏',
    },
    noResultsScreen: {
      noResultsText: '未找到相关结果',
      suggestedQueryText: '试试搜索',
      reportMissingResultsText: '没有找到想要的内容？',
      reportMissingResultsLinkText: '报告缺失的结果',
    },
  },
  examples: {
    label: '示例数据库',
    database: 'Realtime Database 示例',
    firestore: 'Firestore 示例',
  },
  label: '简体中文',
  lang: 'zh-Hans',
  ogLocale: 'zh_CN',
  description:
    '使用 VueFire（Vue.js 官方 Firebase 绑定库）在 Vue 和 Nuxt 中同步 Firestore 与 Realtime Database 数据、管理用户登录并上传文件。',
  nav: {
    guide: '指南',
    api: 'API',
    releaseNotes: '更新日志',
    contributing: '参与贡献',
  },
  groups: { guide: '指南', cookbook: '实践手册', api: 'API 参考' },
  pages: {
    '/guide/': '为什么选择 VueFire',
    '/guide/getting-started': '快速开始',
    '/guide/realtime-data': '实时数据',
    '/guide/querying': '查询数据',
    '/guide/writing-data': '写入数据',
    '/guide/auth': '身份验证',
    '/guide/storage': '存储',
    '/guide/app-check': 'App Check',
    '/guide/other-firebase-services': '其他 Firebase 服务',
    '/guide/ssr': '服务端渲染',
    '/guide/options-api-realtime-data': '选项式 API',
    '/guide/global-options': '全局选项',
    '/guide/troubleshooting': '故障排查',
    '/guide/upgrading': '升级到 3.3',
    '/nuxt/getting-started': '快速开始',
    '/nuxt/configuration': '模块配置',
    '/nuxt/realtime-data': '实时数据',
    '/nuxt/auth': '身份验证',
    '/nuxt/storage': 'Cloud Storage',
    '/nuxt/app-check': 'App Check',
    '/nuxt/ssr': '服务端渲染',
    '/nuxt/emulators': '本地模拟器',
    '/nuxt/environment-variables': '环境变量',
    '/nuxt/deployment': '部署',
    '/nuxt/upgrading': '升级到 1.2',
    '/cookbook/': '手册目录',
    '/cookbook/prototyping': '在 Vue 中使用本地模拟器',
    '/cookbook/loading-state': '加载与错误',
    '/cookbook/rtdb-and-firestore': '同时使用两种数据库',
    '/cookbook/vuex': 'Vuex',
    '/cookbook/migration-v2-v3': '从 VueFire 2 迁移',
    '/cookbook/subscriptions-external': 'Pinia 与已有的 ref',
    '/api/': '包列表',
  },
  theme: {
    editLink: '为此页面提出修改建议',
    lastUpdated: '最后更新于',
    footerMessage: '基于 MIT 许可发布。',
    footerCopyright:
      '版权所有 © 2016-至今 Eduardo San Martin Morote 与 VueFire 贡献者',
    outline: '本页目录',
    prev: '上一页',
    next: '下一页',
    returnToTop: '返回顶部',
    sidebarMenu: '菜单',
    darkMode: '外观',
    lightModeTitle: '切换到浅色主题',
    darkModeTitle: '切换到深色主题',
    langMenu: '切换语言',
    skipToContent: '跳到正文',
    notFoundTitle: '页面未找到',
    notFoundQuote: '此页面不存在或已被移动。',
    notFoundLink: '返回首页',
  },
  search: { button: '搜索', placeholder: '搜索文档' },
  markdown: {
    copy: '复制 Markdown',
    copying: '正在复制…',
    copied: '已复制！',
    view: '查看 Markdown',
    error: '无法复制此页面。请打开“查看 Markdown”手动复制文本。',
  },
}

const ja: Strings = {
  searchModal: {
    searchBox: {
      resetButtonTitle: '検索をクリア',
      cancelButtonText: 'キャンセル',
      resetButtonAriaLabel: '検索をクリア',
      cancelButtonAriaLabel: 'キャンセル',
    },
    footer: {
      selectText: '選択',
      selectKeyAriaLabel: 'Enter キー',
      navigateText: '移動',
      navigateUpKeyAriaLabel: '上矢印キー',
      navigateDownKeyAriaLabel: '下矢印キー',
      closeText: '閉じる',
      closeKeyAriaLabel: 'Esc キー',
      searchByText: '検索サービス提供元',
    },
    errorScreen: {
      titleText: '検索結果を取得できません',
      helpText: 'インターネット接続を確認してください。',
    },
    startScreen: {
      recentSearchesTitle: '最近の検索',
      noRecentSearchesText: '最近の検索はありません',
      saveRecentSearchButtonTitle: '検索を保存',
      removeRecentSearchButtonTitle: '検索履歴から削除',
      favoriteSearchesTitle: 'お気に入り',
      removeFavoriteSearchButtonTitle: 'お気に入りから削除',
    },
    noResultsScreen: {
      noResultsText: '検索結果がありません',
      suggestedQueryText: '次の語句をお試しください',
      reportMissingResultsText: 'お探しの情報が見つかりませんか？',
      reportMissingResultsLinkText: '不足している検索結果を報告',
    },
  },
  examples: {
    label: 'サンプルで使用するデータベース',
    database: 'Realtime Database の例',
    firestore: 'Firestore の例',
  },
  label: '日本語',
  lang: 'ja',
  ogLocale: 'ja_JP',
  description:
    'Vue.js 公式の Firebase バインディングである VueFire を使って、Vue と Nuxt で Firestore と Realtime Database のデータを同期し、サインインを管理し、ファイルをアップロードできます。',
  nav: {
    guide: 'ガイド',
    api: 'API',
    releaseNotes: 'リリースノート',
    contributing: 'コントリビュート',
  },
  groups: {
    guide: 'ガイド',
    cookbook: 'クックブック',
    api: 'API リファレンス',
  },
  pages: {
    '/guide/': 'VueFire を選ぶ理由',
    '/guide/getting-started': 'はじめに',
    '/guide/realtime-data': 'リアルタイムデータ',
    '/guide/querying': 'データのクエリ',
    '/guide/writing-data': 'データの書き込み',
    '/guide/auth': '認証',
    '/guide/storage': 'Storage',
    '/guide/app-check': 'App Check',
    '/guide/other-firebase-services': 'その他の Firebase サービス',
    '/guide/ssr': 'SSR',
    '/guide/options-api-realtime-data': 'Options API',
    '/guide/global-options': 'グローバルオプション',
    '/guide/troubleshooting': 'トラブルシューティング',
    '/guide/upgrading': '3.3 へのアップグレード',
    '/nuxt/getting-started': 'はじめに',
    '/nuxt/configuration': 'モジュールの設定',
    '/nuxt/realtime-data': 'リアルタイムデータ',
    '/nuxt/auth': '認証',
    '/nuxt/storage': 'Cloud Storage',
    '/nuxt/app-check': 'App Check',
    '/nuxt/ssr': 'サーバーサイドレンダリング',
    '/nuxt/emulators': 'ローカルエミュレーター',
    '/nuxt/environment-variables': '環境変数',
    '/nuxt/deployment': 'デプロイ',
    '/nuxt/upgrading': '1.2 へのアップグレード',
    '/cookbook/': 'クックブック一覧',
    '/cookbook/prototyping': 'Vue でローカルエミュレーターを使う',
    '/cookbook/loading-state': '読み込みとエラー',
    '/cookbook/rtdb-and-firestore': '両方のデータベースを使う',
    '/cookbook/vuex': 'Vuex',
    '/cookbook/migration-v2-v3': 'VueFire 2 からの移行',
    '/cookbook/subscriptions-external': 'Pinia と既存の ref',
    '/api/': 'パッケージ一覧',
  },
  theme: {
    editLink: 'このページの修正を提案する',
    lastUpdated: '最終更新日',
    footerMessage: 'MIT ライセンスの下で公開されています。',
    footerCopyright:
      'Copyright © 2016-present Eduardo San Martin Morote と VueFire コントリビューター',
    outline: 'このページの内容',
    prev: '前のページ',
    next: '次のページ',
    returnToTop: 'トップへ戻る',
    sidebarMenu: 'メニュー',
    darkMode: '外観',
    lightModeTitle: 'ライトテーマに切り替える',
    darkModeTitle: 'ダークテーマに切り替える',
    langMenu: '言語を変更',
    skipToContent: '本文へ移動',
    notFoundTitle: 'ページが見つかりません',
    notFoundQuote: 'このページは存在しないか、移動されました。',
    notFoundLink: 'ホームへ戻る',
  },
  search: { button: '検索', placeholder: 'ドキュメントを検索' },
  markdown: {
    copy: 'Markdown をコピー',
    copying: 'コピー中…',
    copied: 'コピーしました',
    view: 'Markdown を表示',
    error:
      'このページをコピーできませんでした。「Markdown を表示」を開いて、テキストを手動でコピーしてください。',
  },
}

const es: Strings = {
  searchModal: {
    searchBox: {
      resetButtonTitle: 'Borrar la búsqueda',
      cancelButtonText: 'Cancelar',
      resetButtonAriaLabel: 'Borrar la búsqueda',
      cancelButtonAriaLabel: 'Cancelar',
    },
    footer: {
      selectText: 'Seleccionar',
      selectKeyAriaLabel: 'Tecla Intro',
      navigateText: 'Navegar',
      navigateUpKeyAriaLabel: 'Flecha arriba',
      navigateDownKeyAriaLabel: 'Flecha abajo',
      closeText: 'Cerrar',
      closeKeyAriaLabel: 'Tecla Esc',
      searchByText: 'Búsqueda con',
    },
    errorScreen: {
      titleText: 'No se pueden obtener resultados',
      helpText: 'Comprueba tu conexión a Internet.',
    },
    startScreen: {
      recentSearchesTitle: 'Búsquedas recientes',
      noRecentSearchesText: 'No hay búsquedas recientes',
      saveRecentSearchButtonTitle: 'Guardar esta búsqueda',
      removeRecentSearchButtonTitle: 'Eliminar esta búsqueda',
      favoriteSearchesTitle: 'Favoritos',
      removeFavoriteSearchButtonTitle: 'Quitar de favoritos',
    },
    noResultsScreen: {
      noResultsText: 'Sin resultados para',
      suggestedQueryText: 'Prueba con',
      reportMissingResultsText: '¿No encuentras lo que buscas?',
      reportMissingResultsLinkText: 'Informar de un resultado que falta',
    },
  },
  examples: {
    label: 'Base de datos del ejemplo',
    database: 'Ejemplo con Realtime Database',
    firestore: 'Ejemplo con Firestore',
  },
  label: 'Español',
  lang: 'es',
  ogLocale: 'es_ES',
  description:
    'Usa VueFire, los bindings oficiales de Firebase para Vue.js, para sincronizar datos de Firestore y Realtime Database, gestionar el inicio de sesión y subir archivos en Vue y Nuxt.',
  nav: {
    guide: 'Guía',
    api: 'API',
    releaseNotes: 'Notas de la versión',
    contributing: 'Contribuir',
  },
  groups: { guide: 'Guía', cookbook: 'Recetas', api: 'Referencia de la API' },
  pages: {
    '/guide/': 'Por qué VueFire',
    '/guide/getting-started': 'Primeros pasos',
    '/guide/realtime-data': 'Datos en tiempo real',
    '/guide/querying': 'Consultar datos',
    '/guide/writing-data': 'Escribir datos',
    '/guide/auth': 'Autenticación',
    '/guide/storage': 'Storage',
    '/guide/app-check': 'App Check',
    '/guide/other-firebase-services': 'Otros servicios de Firebase',
    '/guide/ssr': 'SSR',
    '/guide/options-api-realtime-data': 'Options API',
    '/guide/global-options': 'Opciones globales',
    '/guide/troubleshooting': 'Solución de problemas',
    '/guide/upgrading': 'Actualizar a 3.3',
    '/nuxt/getting-started': 'Primeros pasos',
    '/nuxt/configuration': 'Configuración del módulo',
    '/nuxt/realtime-data': 'Datos en tiempo real',
    '/nuxt/auth': 'Autenticación',
    '/nuxt/storage': 'Cloud Storage',
    '/nuxt/app-check': 'App Check',
    '/nuxt/ssr': 'Renderizado en el servidor',
    '/nuxt/emulators': 'Emuladores locales',
    '/nuxt/environment-variables': 'Variables de entorno',
    '/nuxt/deployment': 'Despliegue',
    '/nuxt/upgrading': 'Actualizar a 1.2',
    '/cookbook/': 'Índice de recetas',
    '/cookbook/prototyping': 'Emuladores locales con Vue',
    '/cookbook/loading-state': 'Carga y errores',
    '/cookbook/rtdb-and-firestore': 'Usar ambas bases de datos',
    '/cookbook/vuex': 'Vuex',
    '/cookbook/migration-v2-v3': 'Migración desde VueFire 2',
    '/cookbook/subscriptions-external': 'Pinia y refs existentes',
    '/api/': 'Lista de paquetes',
  },
  theme: {
    editLink: 'Sugerir cambios en esta página',
    lastUpdated: 'Última actualización',
    footerMessage: 'Publicado bajo la licencia MIT.',
    footerCopyright:
      'Copyright © 2016-presente Eduardo San Martin Morote y colaboradores de VueFire',
    outline: 'En esta página',
    prev: 'Página anterior',
    next: 'Página siguiente',
    returnToTop: 'Volver arriba',
    sidebarMenu: 'Menú',
    darkMode: 'Apariencia',
    lightModeTitle: 'Cambiar al tema claro',
    darkModeTitle: 'Cambiar al tema oscuro',
    langMenu: 'Cambiar idioma',
    skipToContent: 'Saltar al contenido',
    notFoundTitle: 'PÁGINA NO ENCONTRADA',
    notFoundQuote: 'Esta página no existe o se ha movido.',
    notFoundLink: 'Volver al inicio',
  },
  search: { button: 'Buscar', placeholder: 'Buscar en la documentación' },
  markdown: {
    copy: 'Copiar Markdown',
    copying: 'Copiando…',
    copied: '¡Copiado!',
    view: 'Ver Markdown',
    error:
      'No se pudo copiar esta página. Abre «Ver Markdown» para copiar el texto manualmente.',
  },
}

/** The English site is the root locale, the others live under `/<key>/`. */
export const languages = { root: en, de, fr, zh, ja, es } as const

export type LocaleKey = keyof typeof languages

/** The locale a page belongs to, from its path relative to `docs/`. */
export function localeOf(path: string): LocaleKey {
  const first = path.replace(/^\//, '').split('/')[0]
  return first in languages && first !== 'root' ? (first as LocaleKey) : 'root'
}

/** The English path of a page, without its locale prefix. */
export function englishPath(path: string) {
  const locale = localeOf(path)
  const relative = path.replace(/^\//, '')
  return locale === 'root' ? relative : relative.slice(locale.length + 1)
}
