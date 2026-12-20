---
title: 只启动子应用，怎么在完整的采购平台里联调？
description: qiankun 能让子应用独立渲染，登录、权限和字典却仍由主应用提供。我把子应用留在 /contract-app/，用空出来的根路径代理测试环境的主应用，在完整的采购平台里调试本地代码。

role: 前端开发 / 联调方案设计
year: 2021–2025

tags:
  - qiankun
  - 微前端
  - 反向代理
  - 开发体验

highlights:
  - 复用测试环境已发布的主应用，本地只启动正在开发的子应用
  - 让同一份主应用代码按当前站点加载子应用，无需修改菜单或切换入口
  - 保留平台登录、权限、菜单和字典初始化流程，支持子应用热更新

featured: false
draft: false
order: 3
---

## 子应用能独立渲染，接下来呢？

[qiankun 官网有个独立运行微应用的例子](https://v2.qiankun.umijs.org/zh/faq/#如何独立运行微应用)。把入口代码简化一下，大家应该都很熟悉。

```js
if (!window.__POWERED_BY_QIANKUN__) {
  render();
}

export async function mount(props) {
  render(props);
}
```

直接打开子应用，自己调用 `render()`。由主应用加载时，渲染时机交给 qiankun，按 `bootstrap`、`mount`、`unmount` 的生命周期运行。

可放到我们的采购平台里，这个例子离日常开发还差得很远。

假设我要查一个问题，同一张合同审核表，为什么采购员能选某个选项，换成部门经理就看不到了？我可以不要顶部导航，也可以把左边的菜单栏去掉。但我总得能登录、切换账号，拿到这个人的权限和这张表用的字典。要是先给自己配一份本地权限，再手写几个下拉选项，恰好就把我要排查的那段流程跳过去了。

在[企业平台微前端架构改造](/projects/micro-frontend-platform/)里，我们把整套布局、登录、基础权限校验、菜单和字典加载，以及公共能力的初始化都交给了主应用。子应用挂载时就可以开始做业务。这也是当初拆分应用时，我很想保留的一条边界。

为了本地开发，再给每个子应用写一遍启动流程，显然划不来。抽成公共包呢？代码可以共用，可每个子应用还是得知道什么时候检查登录、哪些请求要等权限回来、初始化失败后往哪里跳。主应用改一次启动顺序，还得考虑各个仓库里的独立入口。

最直接的办法就是把主应用也跑起来。于是我改合同页之前，得先启动一个自己根本不会改的工程。等它编译完，登录，点菜单，然后就再也不看它的终端了。

**既然我只关心主应用能不能跑，为什么非得在我电脑上编译它？测试环境里明明已经有一份了。**

## 主应用到底去哪里找子应用？

我们发布到测试环境的主应用，交给浏览器的就是一份 HTML 和一组脚本、样式等静态资源。浏览器执行这份代码，并不需要知道它是在哪台机器上编译的。真正要弄清楚的是，换个地址打开它，接下来的请求会发到哪里。

当时主子应用部署在同一个站点。以合同和比价两个子应用为例，目录约定很简单。

```text
https://www.example.com/               主应用首页
https://www.example.com/contract-app/  合同应用入口
https://www.example.com/price-app/     比价应用入口
```

主应用里调用 [loadMicroApp](https://v2.qiankun.umijs.org/zh/api/) 时，连域名都没写。

```js
loadMicroApp({
  name: 'contract-app',
  entry: '/contract-app/',
  container: '#content',
});
```

这里容易把两件事混在一起。**点哪个菜单会加载子应用，由主应用的路由逻辑决定。加载哪一份前端资源，由 `entry` 决定。** 手动调用 `loadMicroApp` 时，完全可以在不同的路由下给它同一个入口。

仍然借用[统一审批工作台](/projects/unified-approval-workbench/)里的合同表单。同一份合同，可以从采购菜单里打开，也可以从审批待办里打开。

| 从哪里打开 | 地址栏里的路径         | Vue Router 的基路径 | qiankun 的 `entry` |
| ---------- | ---------------------- | ------------------- | ------------------ |
| 采购平台   | `/contract/review`     | `/contract`         | `/contract-app/`   |
| 审批工作台 | `/bpm/contract/review` | `/bpm/contract`     | `/contract-app/`   |

两种情况下，子应用路由要匹配的都是 `/review`。至于页面的脚本放在哪个目录，Vue Router 管不着。

线上还得有一条对应的[服务器路由规则](https://nginx.org/en/docs/http/ngx_http_core_module.html#try_files)。Nginx 收到 `/contract-app/`，应当返回子应用自己的 `index.html`。如果把它也交给主应用的单页路由兜底，qiankun 拿到的就又是主应用。轻则找不到子应用的生命周期，碰上主应用再次触发加载，还可能反复请求自己。排查时，别只看状态码是 200，点开响应看看究竟是哪一份 HTML。

再看一眼那行 `entry: '/contract-app/'`。开头的 `/` 让它从当前站点的根目录寻址，这种写法叫作根相对路径。假如我能让主应用在 `http://localhost:3000/` 这个地址下运行，哪怕主应用的代码一个字都没改，它要取的子应用也就变成了 **`http://localhost:3000/contract-app/`**。

这不正是我可以让本地开发服务器提供的地址吗？

## 先把子应用挪到它上线时的目录

我先让子应用的开发服务器也遵守这套目录约定。下面用现在的工具配置复现当时的做法，省略与路径无关的框架接入代码。

合同应用用的是 Vue 2 和 Vue CLI 5。在 `contract-app/vue.config.js` 里，我先把 [publicPath](https://cli.vuejs.org/config/#publicpath) 配成 `/contract-app/`。

```js
const prefix = '/contract-app/';

module.exports = {
  publicPath: prefix,
  devServer: {
    host: 'localhost',
    port: 3000,
    devMiddleware: { publicPath: prefix },
  },
};
```

这两个位置分别从浏览器和服务器的角度描述同一件事。Vue CLI 的 `publicPath` 会传给 [Webpack 的 output.publicPath](https://webpack.js.org/guides/public-path/)，影响浏览器去哪里取入口脚本和后续分包。[devMiddleware.publicPath](https://webpack.js.org/configuration/dev-server/#devserverdevmiddleware) 决定开发服务器从哪里提供编译结果。后者通常可以沿用前者，这里特意写出来方便对照。

比价应用用 Vue 3 和 Vite，对应的配置是 [base](https://vite.dev/config/shared-options.html#base)，值为 `/price-app/`。

我会先在 Network 里看 `/contract-app/` 返回的 HTML。示例的开发服务器返回了两条脚本地址。

```html
<script defer src="/contract-app/js/chunk-vendors.js"></script>
<script defer src="/contract-app/js/app.js"></script>
```

Vite 会处理它能分析到的[构建资源地址](https://vite.dev/guide/build.html#public-base-path)。Webpack 项目里，[HtmlWebpackPlugin](https://github.com/jantimon/html-webpack-plugin#options) 默认会参考输出路径生成注入的标签。单独抽取的样式也要检查 `<link>` 的 `href`。模板里手写的 `/assets/main.css` 得另查，它指向站点根目录，等主应用加载这份 HTML 时，就会跑去主应用那边找样式。

还有一种更隐蔽的情况，合同表单显示正常，打开下一页却报错。示例里，合同审核页有一条「查看付款条件说明」的链接。点击时，Vue Router 才会通过 `import()` 加载 `PaymentTerms.vue`。这时就要检查新请求的脚本有没有带上 `/contract-app/`。如果项目还用 qiankun 注入的路径设置了 `__webpack_public_path__`，就要查运行时最终用的是哪个值。

到这里，即便能在 `/contract-app/` 拿到子应用的全部资源，登录、权限、菜单依然一个都没回来。折腾了半天，好像只是把子应用换了个地方放。

**可它搬走以后，`http://localhost:3000/` 这个位置就空出来了。**

## 平时能代理后端接口，为什么不能代理主应用？

开发时，我们习惯把 `/api` 代理到测试环境。浏览器向本地发起请求，开发服务器去测试环境取回数据，再把响应交给浏览器。

把同样的办法用在 `/` 上呢？这次让代理取回一份 HTML，再接着取回这份 HTML 引用的主应用脚本和样式。

这里说的「代理根路径」有两个细节。只匹配首页 `/`，主应用的脚本和样式可能拿不到。直接把所有以 `/` 开头的请求都转走，又会把刚刚留给自己的 `/contract-app/` 一并送回测试环境。

所以我先把自己的目录划出来，再处理其他请求。下面是合同项目里 [Vue CLI 的 devServer.proxy](https://cli.vuejs.org/config/#devserver-proxy) 配置。这里用 `127.0.0.1:7200` 模拟测试站点，把下面的 `proxy` 对象传给 `devServer.proxy`。

```js
const upstream = { target: 'http://127.0.0.1:7200', changeOrigin: true, ws: false };

const proxy = {
  '^/api(?:/|$)': { ...upstream },
  '^/(?!contract-app(?:/|$))[a-z0-9-]+-app(?:/|$)': { ...upstream },
  '^/(?!contract-app(?:/|$))': { ...upstream },
};
```

第一条处理接口，第二条处理其他子应用，剩下的主应用页面和静态资源交给第三条。三条规则都不会接走 `/contract-app/` 下的请求。因为示例共用一个上游，只写最后一条也能运行。分开写，方便以后把接口和其他子应用分别指向不同的环境。

还有一处配置很容易漏掉。我把合同项目的 `devServer.historyApiFallback` 设为 `false`，把业务页面刷新交给测试站点处理。本地缺失的脚本应该直接返回 404，拿一份 HTML 补上只会让问题更难查。

现在，在浏览器里输入 `http://localhost:3000/`。

回到当时的项目，明明只启动了合同子应用，出现在眼前的却是采购平台的登录页。输入账号，登录，熟悉的布局和菜单都出来了。就连我暂时用不到的其他业务模块，也好好地待在菜单里。

最值得看的是地址栏。**浏览器还停在 `localhost:3000`。** 代理把主应用的内容取了回来。要是换成一次 302 跳转，地址栏回到测试域名，后面的子应用请求自然也跟着回去了。

接下来，点击「合同审核」。

```text
地址栏   /contract/review        主应用匹配菜单，调用 loadMicroApp
请求     /contract-app/          本地开发服务器返回合同应用 HTML
请求     /contract-app/js/app.js 执行本地入口，挂载合同审核页
```

主应用照常去取 `/contract-app/`。这次，请求落在 `http://localhost:3000/contract-app/`，正好被刚才启动的开发服务器接住了。

到这一步，主应用已经完成登录、权限校验和字典加载，子应用也在真正的 qiankun 环境里挂载了。再去查那个消失的选项，我可以换账号看平台返回的数据，也能在本地表单的过滤逻辑里打断点。两边的代码在同一个页面里运行，只有我正在改的那一份需要在本地编译。

## 另外几个入口会发生什么？

**点了别的子应用。** 这就是我当时为 `xx-app` 单独留一条正则的原因。比如点击比价菜单，主应用请求 `/price-app/`，代理保留完整路径，去测试站点拿 `/price-app/` 和它下面的资源。自己的 `/contract-app/` 也符合这个命名，所以一定要先排除。

**直接打开 `/contract-app/`。** 这个地址是留给 qiankun 取资源的。开发人员误把它当作页面入口时，我把官网示例里的独立渲染分支换成了下面这段逻辑，放在本地联调入口里。

```js
if (!window.__POWERED_BY_QIANKUN__) {
  window.location.href = '/';
}
```

直接访问，浏览器执行子应用脚本，回到主应用首页。由 qiankun 加载时，脚本在微应用环境里执行，正常等待挂载。这也解释了为什么不能图省事，在服务器上把 `/contract-app/` 一律重定向到 `/`。qiankun 也要从这个地址读取 HTML。

**在合同审核页按刷新。** 浏览器这次先请求的是 `/contract/review`。它不在本地资源目录里，代理会把请求交给测试站点。只要测试站点支持 [History 模式的页面回退](https://router.vuejs.org/zh/guide/essentials/history-mode.html)，主应用就能重新初始化，恢复当前菜单，再加载 `/contract-app/`。这里最容易用来排错的线索是，刷新业务页拿到主应用 HTML，加载微应用拿到子应用 HTML。

## 把三个应用跑起来

[下载联调示例源码（ZIP）](/downloads/qiankun-vue-mvp.zip)

我把开头那个「换个账号，为什么少了一个选项」的问题做成了一个最小示例。解压后有三个工程，浏览器只需要打开一个地址。

| 工程           | 技术栈                                  | 资源从哪里来                                   |
| -------------- | --------------------------------------- | ---------------------------------------------- |
| `main-app`     | Vue 2、Vue CLI、Vue Router 3、qiankun 2 | `127.0.0.1:7200/` 的主应用构建产物             |
| `contract-app` | Vue 2、Vue CLI、Vue Router 3            | `localhost:3000/contract-app/` 的本地编译结果  |
| `price-app`    | Vue 3、Vite、Vue Router 4               | `127.0.0.1:7200/price-app/` 的比价应用构建产物 |

先准备一份「已发布的测试环境」。推荐使用 Node.js 24。在解压后的根目录运行下面三条命令。

```sh
npm ci
npm run build:remote
npm run remote
```

第一条命令安装三个工程的依赖。后两条只构建主应用和比价应用，再由一个静态服务提供这两份产物和模拟接口 `/api/session`。平时公司里已经有测试环境，这一步就用不着了。

保持这个终端运行，另开一个终端，在同一目录执行 `npm run dev`。这条命令只启动合同应用。默认端口被占用时，可以统一修改根目录的 `ports.cjs`。打开 `http://localhost:3000/`，可以顺着菜单做三个实验。

**先点「合同审核」，再切换用户。** 采购员可以选「验收后付款」和「预付 30%」，部门经理只能选第一项。看一下 `/api/session` 的响应，付款条件字典里始终有两项。主应用把当前用户和字典一起传给合同应用，`ContractReview.vue` 里的 `visibleTerms` 根据用户有没有 `prepay` 权限过滤选项。现在就可以在这里下断点了。

**再从「审批工作台」进入，点「查看付款条件说明」。** 同一个 `<router-link to="/terms">`，从合同菜单进入会跳到 `/contract/terms`，从审批工作台进入却是 `/bpm/contract/terms`。主应用挂载合同时传入了不同的 `routerBase`，合同应用用它创建 [Vue Router 3](https://v3.router.vuejs.org/api/#base) 实例。

```js
const router = new VueRouter({
  mode: 'history',
  base: routerBase,
  routes: [
    { path: '/review', component: ContractReview, props: { user, terms } },
    { path: '/terms', component: () => import('./PaymentTerms.vue') },
  ],
});
```

两个页面都可以直接刷新。再看 Network，说明页对应的脚本仍从 `/contract-app/` 加载。至此，页面路由和资源目录的区别就能在浏览器里看到了。

**最后切到「比价列表」。** 同一个用户出现在了 Vue 3 的页面上。比价应用用 [createWebHistory('/price')](https://router.vuejs.org/api/functions/createwebhistory) 匹配 `/list`。为了让 qiankun 2 能通过 HTML 入口加载它，示例用 [Vite 的库模式](https://vite.dev/guide/build.html#library-mode) 生成普通脚本，在代理 `window` 上用应用名 `price-app` 暴露生命周期。此时并没有启动 Vite 开发服务器。

## 本地热更新还在吗？

在当时的项目里，热更新照常可用。主应用跑的是测试环境已经打包好的代码，子应用仍然连着自己的开发服务器。

这个现象也可以自己试。回到「合同审核」，在顶部的「主应用便签」里写几个字，然后打开 `contract-app/src/ContractReview.vue`，改一下模板中的标题并保存。合同标题会马上变化，刚才写下的便签还在。

如果页面能打开，保存后却没反应，可以检查一下 WebSocket 的连接地址。示例把热更新连接也放在 `/contract-app/` 下，并让[开发客户端跟随页面的主机名和端口](https://webpack.js.org/configuration/dev-server/#websocketurl)，这样就不会把这条连接代理到测试站点。

```js
// contract-app/vue.config.js 中的 devServer 配置片段
const hmr = {
  hot: true,
  liveReload: false,
  client: { webSocketURL: 'auto://0.0.0.0:0/contract-app/ws' },
  webSocketServer: { type: 'ws', options: { path: '/contract-app/ws' } },
};
```

## 如果再做一次，我会把哪些事提前定下来？

这套办法最适合只改业务子应用的时候。测试环境一旦不可用，本地联调也会受影响。要是正在改主应用传给子应用的参数，测试站点上那份旧代码也帮不上忙，该一起启动的工程还是得一起启动。

如果再设计一次，我会在平台接入第一批子应用时，就把下面三件事定下来。

第一，**把页面路由、资源目录和环境地址分开配置。** 应用清单里记录应用名和资源目录，菜单决定页面挂在哪里，开发工具根据当前要调试的应用生成代理规则。测试和生产都沿用 `/contract-app/`，接口地址等环境差异留到运行时提供，同一份构建产物才有机会跨环境复用。以后需要两个子应用一起调，也只要多指定一个本地目录和对应的开发端口。

第二，**把本地登录当作平台正式支持的一种开发场景。** 我们当时配好接口代理就能正常登录，但浏览器不会把测试域名下的 Cookie 自动交给 `localhost`。换一套单点登录系统，要提前约定开发域名、HTTPS、回调地址和会话范围。`changeOrigin` 能改代理发往上游的 Host，解决不了这些问题。

第三，**让开发者一眼看出自己在调哪个版本。** 我会在开发环境显示主应用版本、各子应用的实际来源，允许指定兼容的测试版本。再给联调工具补一组自动检查，覆盖菜单进入、深层链接刷新、切换应用和热更新。尤其要保证本地缺失的脚本明确返回 404。调了半天断点都不进，最后才发现加载的是测试环境的旧代码，比一开始就报错麻烦多了。

回头看，官网示例里那句 `render()` 留给我一个挺有意思的问题。为了让子应用独立开发，我们究竟需要它独立到什么程度？

对当时做业务的我来说，能只打开合同仓库，启动一个开发服务，就在完整的采购平台里改那张表单，已经足够了。
