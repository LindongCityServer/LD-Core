# 智慧临东 · LD Core

<p align="center">
  <img src="docs/smart-lindong.jpg" alt="智慧临东" width="200" height="200">
</p>

**在 Minecraft 基岩版里，输入 `/智慧临东`，从一条公交线路找到下一站，也能读公告、查地点、浏览地图画。**

[看界面设计](#界面预览) · [安装与升级](#安装与升级) · [命令与权限](#命令与权限) · [从源码构建](#从源码构建)

| 想做什么 | 从哪里开始 |
| --- | --- |
| 在已安装的服务器上使用 | 输入 `/ldcore` 打开主菜单。只看公告可用 `/公告` 或 `/sa` |
| 下载已发布版本 | [GitHub Releases 与校验文件](https://github.com/LindongCityServer/LD-Core/releases) |
| 使用临东通卡包 | [构建 **0.3.4**](#从源码构建)，再按[卡包说明](#临东通卡包)配置 LDPassBridge |
| 查看公交站点详情 | 安装配套传送适配器。线路缓存保留票价、首末班及分方向发车时间 |

### 试一次环线查询

假设一条线路依次经过「东门 → 广场 → 南口 → 广场 → 北门」。从雨城通查找「广场」，打开途经线路，选择第 2 站就会看到下一站「南口」，选择第 4 站则会看到「北门」。到达最后一站时，界面会提示已到终点。

反向站序仅供查阅，保留原线路的站次编号。始发站首末班时间不能用来推算本站到站时间。站点查询需要配置地点与线路数据。

> **服主须知**　完整功能需要 LeviLamina、LSE QuickJS 和 Node.js，以及配套行为包与资源包。仅导入两包无法运行服务端插件。联试目标为 BDS 1.26.60.6，手机排版、地图画和权限交互仍需实机验证。

开发者：临东市服务器管理委员会 · 智慧临东　[MIT](LICENSE) · [第三方说明](NOTICE.md)

## 界面预览

**以下均为方案 B 最新版 HTML 原型设计稿，非游戏实机截图。** 地点、新闻、卡片和地图画使用原型示例数据。实际可用功能见下方说明，控件比例与换行以游戏客户端为准。点击图片可查看大图。

| 主菜单 · 设计稿 | 雨城通 · 设计稿 |
| :---: | :---: |
| [![主菜单（HTML 原型设计稿）](docs/previews/main.jpg)](docs/previews/main.jpg) | [![雨城通（HTML 原型设计稿）](docs/previews/yct.jpg)](docs/previews/yct.jpg) |

| 传送系统 · 设计稿 | 地图画检索 · 设计稿 |
| :---: | :---: |
| [![传送系统（HTML 原型设计稿）](docs/previews/tp.jpg)](docs/previews/tp.jpg) | [![地图画检索（HTML 原型设计稿）](docs/previews/art.jpg)](docs/previews/art.jpg) |


<details>
<summary><strong>雨城通 · 新闻、公交与搜索</strong>（10 张）</summary>

| 公告与新闻 · 设计稿 | 新闻正文 · 设计稿 |
| :---: | :---: |
| [![公告与新闻（HTML 原型设计稿）](docs/previews/news.jpg)](docs/previews/news.jpg) | [![新闻正文（HTML 原型设计稿）](docs/previews/detail.jpg)](docs/previews/detail.jpg) |

| 历史新闻 · 设计稿 | 网络异常 · 设计稿 |
| :---: | :---: |
| [![历史新闻（HTML 原型设计稿）](docs/previews/history.jpg)](docs/previews/history.jpg) | [![网络异常（HTML 原型设计稿）](docs/previews/offline.jpg)](docs/previews/offline.jpg) |

| 离线缓存 · 设计稿 | 长文分页 · 设计稿 |
| :---: | :---: |
| [![离线缓存（HTML 原型设计稿）](docs/previews/cacheDemo.jpg)](docs/previews/cacheDemo.jpg) | [![长文分页（HTML 原型设计稿）](docs/previews/long.jpg)](docs/previews/long.jpg) |

| 公共交通 · 设计稿 | 线路示例 · 设计稿 |
| :---: | :---: |
| [![公共交通（HTML 原型设计稿）](docs/previews/traffic.jpg)](docs/previews/traffic.jpg) | [![线路示例（HTML 原型设计稿）](docs/previews/route.jpg)](docs/previews/route.jpg) |

| 导航目的地 · 设计稿 | 综合搜索 · 设计稿 |
| :---: | :---: |
| [![导航目的地（HTML 原型设计稿）](docs/previews/navTo.jpg)](docs/previews/navTo.jpg) | [![综合搜索（HTML 原型设计稿）](docs/previews/lookup.jpg)](docs/previews/lookup.jpg) |

</details>

<details>
<summary><strong>传送系统 · 地点、家园与玩家请求</strong>（14 张）</summary>

| 地点搜索 · 设计稿 | 地点详情与上空落点 · 设计稿 |
| :---: | :---: |
| [![地点搜索（HTML 原型设计稿）](docs/previews/placeSearch.jpg)](docs/previews/placeSearch.jpg) | [![地点详情与上空落点（HTML 原型设计稿）](docs/previews/poi.jpg)](docs/previews/poi.jpg) |

| 家园管理 · 设计稿 | 新建家 · 设计稿 |
| :---: | :---: |
| [![家园管理（HTML 原型设计稿）](docs/previews/home.jpg)](docs/previews/home.jpg) | [![新建家（HTML 原型设计稿）](docs/previews/new.jpg)](docs/previews/new.jpg) |

| 前往家园 · 设计稿 | 编辑家园 · 设计稿 |
| :---: | :---: |
| [![前往家园（HTML 原型设计稿）](docs/previews/go.jpg)](docs/previews/go.jpg) | [![编辑家园（HTML 原型设计稿）](docs/previews/edit.jpg)](docs/previews/edit.jpg) |

| 申请并入公共传送点 · 设计稿 | 删除确认 · 设计稿 |
| :---: | :---: |
| [![申请并入公共传送点（HTML 原型设计稿）](docs/previews/merge.jpg)](docs/previews/merge.jpg) | [![删除确认（HTML 原型设计稿）](docs/previews/del.jpg)](docs/previews/del.jpg) |

| 返回死亡点 · 设计稿 | 随机传送 · 设计稿 |
| :---: | :---: |
| [![返回死亡点（HTML 原型设计稿）](docs/previews/dead.jpg)](docs/previews/dead.jpg) | [![随机传送（HTML 原型设计稿）](docs/previews/random.jpg)](docs/previews/random.jpg) |

| 公共传送点 · 设计稿 | 玩家传送 · 设计稿 |
| :---: | :---: |
| [![公共传送点（HTML 原型设计稿）](docs/previews/warp.jpg)](docs/previews/warp.jpg) | [![玩家传送（HTML 原型设计稿）](docs/previews/tpa.jpg)](docs/previews/tpa.jpg) |

| 收到传送请求 · 设计稿 | 传送偏好 · 设计稿 |
| :---: | :---: |
| [![收到传送请求（HTML 原型设计稿）](docs/previews/prompt.jpg)](docs/previews/prompt.jpg) | [![传送偏好（HTML 原型设计稿）](docs/previews/prefs.jpg)](docs/previews/prefs.jpg) |

</details>

<details>
<summary><strong>地图画 · 预览与辅助摆放</strong>（6 张）</summary>

| 作品详情 · 设计稿 | 领取结构方块 · 设计稿 |
| :---: | :---: |
| [![作品详情（HTML 原型设计稿）](docs/previews/work.jpg)](docs/previews/work.jpg) | [![领取结构方块（HTML 原型设计稿）](docs/previews/block.jpg)](docs/previews/block.jpg) |

| 旋转与摆放 · 设计稿 | 设置原点 · 设计稿 |
| :---: | :---: |
| [![旋转与摆放（HTML 原型设计稿）](docs/previews/assist.jpg)](docs/previews/assist.jpg) | [![设置原点（HTML 原型设计稿）](docs/previews/originTitle.jpg)](docs/previews/originTitle.jpg) |

| 摆放说明 · 设计稿 | 无搜索结果 · 设计稿 |
| :---: | :---: |
| [![摆放说明（HTML 原型设计稿）](docs/previews/placeGuide.jpg)](docs/previews/placeGuide.jpg) | [![无搜索结果（HTML 原型设计稿）](docs/previews/empty.jpg)](docs/previews/empty.jpg) |

</details>

<details>
<summary><strong>智慧临东设置</strong>（4 张）</summary>

| 智慧临东设置 · 设计稿 | 进服提醒 · 设计稿 |
| :---: | :---: |
| [![智慧临东设置（HTML 原型设计稿）](docs/previews/coreSettings.jpg)](docs/previews/coreSettings.jpg) | [![进服提醒（HTML 原型设计稿）](docs/previews/noticePrefs.jpg)](docs/previews/noticePrefs.jpg) |

| 关于智慧临东 · 设计稿 | 更新日志 · 设计稿 |
| :---: | :---: |
| [![关于智慧临东（HTML 原型设计稿）](docs/previews/about.jpg)](docs/previews/about.jpg) | [![更新日志（HTML 原型设计稿）](docs/previews/changelog.jpg)](docs/previews/changelog.jpg) |

</details>

## 玩家可以做什么

| 主菜单入口 | 功能 | 本版边界 |
|---|---|---|
| 雨城通 | 最新新闻、历史检索、阅读进度、进服提醒、地点与线路查询 | 默认离线。地点和线路入口依赖传送适配，线路每页六站，可反向查看站序 |
| 临东通 | 交通卡领取、卡包、余额和交易记录 | 需要 LDPass 游戏接口和玩家绑定，领卡由本人在网页确认 |
| 传送系统 | 家园、公共地点、玩家请求、随机传送、死亡返回、偏好 | 需安装匹配的 TpSystem 适配版。默认免费 |
| 地图画 | 名称和日期检索、尺寸、结构方块、四向旋转及坐标辅助 | 仅展示有权查看的作品。公开包无作品数据 |
| 个人中心 | 用一个开关显示或隐藏称号，编辑后点「保存设置」 | 支持 §b、&b 等颜色码，最多 32 个 UTF-16 代码单元。关闭保留文本，清空恢复可用的分配称号 |
| 智慧临东设置 | 公告提醒、传送偏好、关于、更新日志 | 关于页显示智慧临东 LD Core 和核心版本 |

## 运行环境

| 组件 | 目标版本 |
|---|---|
| Bedrock Dedicated Server | 1.26.60.6，原联试使用 NetherNet |
| LeviLamina | 26.60.14 |
| Legacy Script Engine | 0.23.4，QuickJS 与 Node.js 两个运行时 |
| 行为包脚本 | `@minecraft/server` 2.0.0、`@minecraft/server-ui` 2.4.0-beta |
| 世界 | 需要 Beta APIs。请先在世界副本上评估实验功能影响 |

界面由原生 DDUI 绘制。脚本使用多按钮行、输入框、下拉列表和资源包图片。字号、换行、控件间距与滚动区域受客户端和 GUI 缩放影响。

## 安装与升级

1. 准备同一版本的 ZIP 和 `.sha256`。在 PowerShell 使用 `Get-FileHash .\LD-Core-0.3.4.zip -Algorithm SHA256` 对照摘要，解压到暂存目录。
2. 按服务器现有流程正常停服。保存插件、配置、世界、包注册表及顺序的备份。临东联试环境沿用原有 `smoke13.py` 回收与存档流程。
3. 将 `mods/` 中需要的模块合并到 BDS 的 `mods/`。保留已有 `LDCore/state/`、`LDTitle/roles.json`、`LDPublicData/settings.json` 和本地缓存。初装时把 `examples/` 下的文件按相对路径放进服务器根目录，只补缺失项。示例启用本地公告，欢迎与 MOTD 默认开启。
4. 将 `behavior_packs/LDMapArtUI` 与 `resource_packs/SmartLindong` 放入对应包目录。在世界的行为包和资源包注册表中分别登记下表条目。已有同 UUID 时更新版本，保留其他包和原顺序。旧版 LDMapArtUI 不应同时加载。
5. 如需地点和传送功能，先按下节完成本地适配。未安装适配时，主菜单仍显示这些入口，但对应命令不可用。
6. 启动后查看加载日志，在普通玩家账号上测试 `/ldcore`、`/sa` 和 `/mapart`。首次使用地图画时，空列表是正常结果。再用管理员账号验证权限边界。

| 注册表 | pack_id | version |
|---|---|---|
| `world_behavior_packs.json` | `05355b19-e5b3-4368-91fa-984d348f9341` | `[0,3,4]` |
| `world_resource_packs.json` | `ba0a4e70-df94-4557-8be4-a4c6533ce3a4` | `[0,3,4]` |

本项目不修改服务端网络协议、已有地图画、建筑或资源包顺序。旧版 onJoin、Server_Announcements 和 infoMotd 与同名模块同时存在时，LDCore 会跳过冲突模块。行为记录、地图索引、LDAtlas、ldbuild、WorldEdit 和 LDWECompat 等独立组件不在本包内。

## 从源码构建

使用 Python 3.10+ 与 Node.js 22.18+，建议 Node.js 24。无需安装 npm 包。以下命令在仓库根目录执行。

```sh
python -B build.py
```

构建生成 `dist/`、`LD-Core-0.3.4.zip` 和同名 SHA-256 校验文件。脚本先运行离线测试，再打包并逐文件回读。构建不连接 BDS 或雨城通。不要把服务器运行目录用作构建目录。若发现旧产物，先将原 `dist/` 移出工作目录再切换构建模式。

### 可选的 TpSystem 本地适配

家园和公共传送点名称支持原有的 § 颜色码及 & 写法，例如 `&b临东站`。编辑时保留原始文本，搜索公共传送点时可直接输入「临东站」。

公开包不包含 PPOUI 的第三方插件主体。持有临东联试版 TpSystem 0.7.0 源码时，可针对指定基线生成含传送模块的本地包。

```sh
python -B build.py --tp "D:/local/TpSystem/index.js"
```

- 构建器校验去除 BOM、统一为 LF 后的源码 SHA-256。只接受已核对的临东基线，其他版本须先审阅差异。输入文件不会被覆盖。输出文件名带 `-local-tp`，仅供本地使用。
- 适配包沿用原有 `config/TpSystem/` 配置、权限、GUI 和数据库。首次导入空数据库需要原插件的 `json/` 目录及 Home、Warp、Death、PlayerSeting、MergeRequest 五份 JSON。不要用空模板替换已有玩家数据。
- `Home.GoHome`、`Warp.GoWarp`、`TPA.Player_Player`、`TPR.Money`、`Death.GoDelath` 默认均为 0。最后一个字段沿用上游拼写。免费路径跳过经济插件，传送费用独立于临东通。仅在开启经济功能并配置正价时收费。

## 命令与权限

唯一的操作员名单是 BDS 根目录的 `permissions.json`。使用原生 `op` 和 `deop` 管理。TpSystem 管理界面直接检查玩家原生 OP 状态，不再创建或读取 Perm.json，也不再注册 tps op 和 tps deop。旧插件管理员不自动取得服务器操作员权限。离线身份匹配仅由本地联试环境处理。


| 命令 | 使用者 | 说明 |
|---|---|---|
| `/ldcore`、`/智慧临东` | 玩家 | 打开完整主面板 |
| `/ldcore wallet`、`/ldpass wallet` | 玩家 | 打开本人的临东通卡包，需启用 LDPassBridge |
| `/sa`、`/公告` | 玩家 | 手动查看公告 |
| `/sa mute`、`/sa unmute` | 玩家 | 关闭或恢复本条进服提醒 |
| `/sa classic` | 玩家 | 打开经典本地公告，供应急使用 |
| `sa reload` | 控制台 | 重载本地公告配置 |
| `/mapart`、`/mapart classic` | 玩家 | 打开 DDUI 或经典地图画检索 |
| `/mapart search <关键词>`、`/mapart info <ID>` | 玩家 | 仅返回可见作品 |
| `/mapart claim <ID>` | 创造模式管理员 | 服务端核对来源和背包后发放结构方块 |
| `/tps gui` | 玩家 | 打开已适配的传送系统 |
| `ldtitle get/set/op/remove <XUID> [称号]` | 控制台 | 选择其中一个操作，op 表示仅管理员可佩戴 |

## 配置与数据流

**称号。** 个人中心保存后更新名牌和聊天栏。显示称号时，LDCore 接管普通公屏发言，以带称号的文本广播一次。命令、隐藏称号和无称号发言保留原流程。若另有禁言、分频道或聊天格式插件，上线前需验证广播范围和拦截顺序。

**公告。** 编辑 `config/LDCore/Server_Announcements.json` 的 `FORM_TITLE` 和 `CONTENT`。联网信息源关闭时使用本地公告。启用后每次真人进服只选最新有效新闻，不按分类、置顶或已读状态筛选。已静音的版本不再自动弹出，也不会改推旧文。玩家仍可手动查看。以 XUID、新闻 ID 和内容版本保存状态。空 XUID 时用离线昵称分开保存阅读进度与免打扰。正文按段落、句末分页，标题单独显示。若接口明确报告旧内容读取失败，沿用本地缓存的历史新闻。

**雨城通。** `mods/LDPublicData/settings.json` 中 `enabled` 默认是 `true`。升级保留旧配置时，请核对 enabled 和 allowCityFlight 后重启。Node.js 模块只读请求 `yct.shangxiaoguan.top` 的公开接口。

| 路径 | 数据 |
|---|---|
| `/api/v1/public/operations` | 发布时间、标题和 markdown 原文，按纯文本展示 |
| `/api/v1/public/map/markers` | 地点名称、地址、简介、世界和坐标 |
| `/api/v1/public/transit/overview` | 线路与站点列表 |

公告、地点和线路默认每 5 小时分别刷新。要改为每小时刷新，在 `mods/LDPublicData/settings.json` 中设置 `"refreshHours": 1` 并重启。默认模式下缓存超过 5 小时标记过期，每小时模式下超过 65 分钟标记过期。手动刷新只请求新闻。

启动时复用有效期内的数据，缺失、到期或上次同步失败时重新同步。旧线路缓存缺少 fare、firstLastBus 或 times 字段时立即刷新，未公布的空值仍然有效。LDSign 在开服时离线编译，升级旧缓存时应先同步线路再编译。单次请求超时 60 秒，最多重试一次。同一请求合并，网络异常优先读取成功缓存，鉴权拒绝时停止复用。正文不作为命令执行。桥接每片最多 1040 个 URI 编码字符，单组最多 256 片。阅读位置和免打扰状态保存在 `mods/LDCore/state/`。

**雨城通地点传送。** 在智慧临东的雨城通或传送菜单进入。输入地点名，选中结果后点「传送到这里」。检索兼容全半角括号与常用间隔号。成功缓存不会因时间或普通网络故障失去传送能力。点击时会重新核对 ID、名称、坐标和当前配置。

地点统一使用主世界坐标，不需要世界名。未单独指定落点时，默认启用 allowCityFlight。在免费配置下，创造模式玩家点击后立即传送到主世界目标上空（Y=322），无需提前飞行。若区块尚未就绪，传送后才尝试临时加载该区块。地形加载后自动调整至最高方块上方五格。离开目标范围、退出或再次传送会取消旧任务。点使用原坐标，矩形使用中心，多矩形取最大矩形中心，折线取半程点，多点取最靠近均值的实际点，多边形通过水平截线选内部位置。空几何明确提示无坐标。

**公共交通。** 输入线路或站名。每页六站，支持反向、恢复和返回检索页。同名记录显示起终点与序号。选择「查看临东通卡包」可查看交通卡。

以下为虚构配置结构，不能直接作为实际落点。

```json
{
  "enabled": true,
  "allowCityFlight": true,
  "categories": {},
  "floorBlocks": ["minecraft:stone"],
  "landings": {
    "example-marker": {
      "dimid": 0,
      "x": 100, "y": 70, "z": 200, "skyY": 104
    }
  }
}
```

显式配置的落点仍按世界、坐标和地面检查执行。

### 世界地图画

公开包不含世界结构、地图像素、玩家数据或本服权限。保留原服的 config/LDCore/MapArt.json，启用地图画插件。首次安装可参考 examples 下的配置。旧登记作品仍可从 /mapart classic 访问。

开服前加入地图画并关闭 BDS。先安装本地构建，使用 Python 3.12 执行以下命令。将路径替换为含 server.properties、worlds、mods 和两个资源目录的服务器根目录。

    python -m pip install amulet-nbt cramjam Pillow
    python tools/prestart_gallery.py "D:/BDS"

把第二条命令设为启动器的开服前步骤，返回非零时停止启动。也可以用下列单条命令生成成功后启动指定程序，最后的文件名按本机实际入口填写。

    python tools/prestart_gallery.py "D:/BDS" --start bedrock_server_mod.exe

工具读取 level-name 对应世界的 db，生成临时目录，检查数据库文件是否发生变化，校验缩略图后更新本地构建。不要与存档写入或另一份生成任务并行运行。重复运行会更新同名图片和目录，未收录的旧文件不再列出。无平面地图画或生成失败时检查错误并修复后再启动。独立构建可用 `python tools/prestart_gallery.py dist --db "D:/backup/world/db"`，此模式不启动服务。

索引器读取 CURRENT、MANIFEST、有效表和写入日志，按序列号处理覆盖与删除。独立图片日期由 dates.json 按完整结构名提供 fileCreated、fileDate。数据库文件时间不作为作品日期。仅收录带地图 UUID 且朝向一致的平面结构。缺失像素时保留检索记录并提示。

开服后 LDCore-MapArt 直接读取 mods/LDCore-MapArt/images16.json，保留 images16.json.version 变更时的重载功能。DDUI 不再枚举世界结构或输出 GalleryIndex，请移除旧启动器中依赖此标记的刷新任务。新增结构在下一次离线生成后可见。公开包不含本服目录。

需要分步生成时可用 `python tools/index_structures.py "D:/backup/world/db" - "D:/private/gallery"` 输出到新目录，再执行 `python tools/install_gallery.py D:/private/gallery dist` 装入全新构建。第二个参数也可传已有 LDMapIndex 像素哈希表用于比对。先完成公开包构建，不要发布带有私人作品的目录。更换图片后记得更新行为包、资源包及世界注册版本。列表和详情展示缩略图，点图放大。缺图时显示可用部分。

输入 /mapart，按作品 ID、结构名、命名空间、空格分隔的多个关键词、宽×高或有来源的日期搜索。详情支持跨页切换，点击缩略图可放大查看。DDUI 静态图片依赖资源包，请勿将受限作品放入公共资源包。创造模式 OP 领取后，放置事件配置 load 模式、完整名称、原始尺寸、偏移 0/1/0 和初始旋转、镜像。延迟读回后发送原生 BlockActorDataPacket。请按摆放辅助先搭墙再加载，确认预览框范围不覆盖建筑。


## 开发与验证

| 路径 | 作用 |
|---|---|
| `base-src/` | LDCore、LDTitle、地图画与旧 DDUI 的兼容基线 |
| `src/copy.js` | 统一中文文案。构建时同步到行为包和服务端 |
| `src/smart.js`、`src/tp-ui.js` | 页面注册、导航、会话隔离、表单与回调 |
| `src/core.js`、`src/public-data.js` | 公告状态、消息分片和异步缓存 |
| `src/places.js`、`src/tpa.js` | 地点校验和玩家传送请求 |
| `textures/` | 22 张固定 PNG，合计约 115 KiB，构建上限 150 KiB |
| `tests/` | 模拟 BDS、DDUI 和数据源的离线测试 |
| `examples/` | 无玩家记录的首次配置 |

构建完成后可单独运行 `node tests/ui.cjs` 和 `node tests/plugins.cjs`。公开构建跳过依赖第三方插件主体的集成用例。带 `--tp` 的构建会追加家园、传送、免费、收费与失败返还测试。

### 本次更新

- 统一主面板、设置、关于和更新日志。加入新闻分页、会话清理和地图画旋转辅助。
- 修正家园上限多建一项、免费操作仍查询余额、玩家传送失败扣费、死亡点退款缺参及随机传送失败处理。
- 限制固定资源体积。将受限作品、玩家数据、业务缓存与公开构建分离。

### 排查与回滚

- 主命令不存在时，检查 LDCore 和 QuickJS 启动日志。命令成功但界面未出现时，检查行为包 UUID、Beta APIs、脚本依赖版本及脚本报错。
- 图标缺失时，检查客户端是否下载并应用了 SmartLindong 资源包。传送入口无响应时，检查是否安装本地适配版及其配置。
- 回滚前正常停服，按备份恢复插件、行为包、资源包和世界注册表。单独保留最新的玩家状态与数据库，避免直接用旧文件覆盖。重启后验证原公告、传送及地图画入口。

提交问题时请附版本、复现步骤和脱敏日志。请勿上传真实 XUID、玩家名单、世界存档、令牌或受限地图画。

## 临东通卡包

当前源码构建默认包含 LDPassBridge，服务默认关闭。旧构建命令中的 `--wallet-bridge` 仍可使用，只为压缩包保留 `-wallet` 后缀。已发布的 v0.3.3 仍使用演示卡包。

主菜单「临东通」、线路页、/ldcore wallet 和 /ldpass wallet 使用同一页。切换交通卡可查看该卡余额、冻结额和交易记录，每页五笔。领取与绑定链接仅私发给本人，五分钟内登录临东通确认，返回游戏刷新。不要转发链接。未连接时不生成演示数据。

服务端安装 LDPassBridge（LSE Node.js）。在 mods/LDPassBridge/private.json 设置 enabled 为 true、origin 为临东通 HTTPS 源、key 为专用实例密钥。可选 offer.templateId 指向已在 GameOffer 开放 grantValue 的交通卡模板。请勿提交私有配置和 state。需要同时配套 LDPass 游戏分支的数据表、已启用的 GameInstance、GAME_WEB_ORIGIN 和 GAME_TICKET_SECRET。与 Xbox 入服校验分开配置。

读取使用 game:link、game:passes 和 game:ledger 权限，配置领卡时另需 game:claim。仅查询本人绑定且属于当前发卡方的非门禁卡。保留 client.create、lookup、diskJournal 与订单恢复，game:use 和 game:orders 供单独授权的服务端联动使用。卡包没有支付或扣款按钮，不自动扣费。联动方按外部订单号幂等处理履约，不能以网页关闭或链接生成为成功凭据。

## 临东通 Xbox 入服校验

校验默认关闭。启用后，LDCore 在欢迎流程前核对服务器取得的 Xbox 用户 ID、真实游戏名和临东通短期入服许可。模拟玩家保持原行为。LDPublicData 中的 Node 任务负责每三秒同步许可，无需额外安装 LDJoin。

1. 先在测试服启用 Xbox 在线身份验证，确认 server.properties 中只有一条 online-mode=true。保留既有白名单。
2. 在服务进程环境中配置与临东通服务端一致的 LINDONG_BDS_KEY。使用 32 字节随机值的无填充 base64url 编码。不要写进源码、日志或资源包。
3. 确认 QuickJS 和 Node 两个模块均已安装。创建空文件 config/LDCore/require-xbox.flag，重启服务。确认同步日志显示 ready，并实测已授权与未授权账号。无需另启旧同步脚本。
4. 许可快照只写入服务器的 mods/LDCore/state/permits.json。时间偏差超过五秒可能影响同步。快照过期十五秒、缺失、读取失败或身份不符时拒绝新连接。已在线玩家不受影响。移走开关文件并重启可恢复原入服规则。

必须确认 LDCore 实际加载成功。插件未加载时不会执行这些检查，不能替代服务器原有的在线验证和白名单。

## 一起建设临东

遇到站次或方向问题？附上脱敏后的站序、所选站次、预期下一站和实际显示。反馈界面问题时，请注明客户端版本、设备与 GUI 缩放。

可在 [Issues](https://github.com/LindongCityServer/LD-Core/issues) 提交反馈或展示作品。请先遮住玩家名、服务器地址和私人聊天。想跟进更新，可以点 **Star** 收藏仓库，或在 **Watch → Custom → Releases** 订阅新版本。

**临东城市系列**　[LDSign · 路牌与公交站牌](https://github.com/LindongCityServer/LDSign) · [LD Signal · 路口信号与绿波](https://github.com/LindongCityServer/LDSignal)
