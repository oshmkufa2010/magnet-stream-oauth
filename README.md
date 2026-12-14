# magnet-stream-oauth

Magnet Stream 连接 Bangumi 账号时用的 OAuth 中转页，通过 GitHub Pages 发布：

```
https://oshmkufa2010.github.io/magnet-stream-oauth/bangumi-callback/
```

## 为什么需要它

Bangumi 的 OAuth 应用只能登记一个回调地址，而自部署的 Magnet Stream 多半只有局域网地址，每个部署还都不一样。所以各个部署在 [bgm.tv/dev/app](https://bgm.tv/dev/app) 登记的都是上面这个公共页面：

1. 实例发起授权时，把浏览器当前的访问地址放进 `state`：`<随机串>.<base64url(访问地址)>`。
2. Bangumi 授权后带着 `code` 和 `state` 跳到这个页面。
3. 页面从 `state` 里取出访问地址，让浏览器跳到 `<访问地址>/oauth/bangumi/callback`，查询参数原样带过去。
4. 实例核对随机串，用 `code` 和自己的 App Secret 换令牌。

## 它做什么、不做什么

- 只有一个静态 HTML 文件（[`bangumi-callback/index.html`](bangumi-callback/index.html)），没有后端，不加载第三方脚本，不保存也不上传任何东西。
- 页面能看到 `code`，但没有 App Secret 换不了令牌；`state` 里的随机串也只有发起授权的那个实例认。
- 访问地址是局域网、本机、Tailscale 这类地址时直接跳转；是公网域名时先显示目标地址，点「继续」才跳，免得这个页面被当成跳板。
- `state` 里不是一个纯粹的 http(s) 访问地址（比如带了路径）时不跳转。

## 自己托管

不想用这里的页面，可以把 `bangumi-callback/index.html` 放到任何静态站点上，然后把 Bangumi 后台的回调地址和 Magnet Stream 的 `BANGUMI_REDIRECT_URI` 都设成它的地址。
