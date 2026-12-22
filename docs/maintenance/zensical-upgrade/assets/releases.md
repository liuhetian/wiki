<!-- 存档：GitHub Releases 原文，0.0.70、UI 0.0.37 及以前 2026-10-15 抓取，0.0.71–0.0.73、UI 0.0.38–0.0.40 2026-10-28 补抓，0.0.74、UI 0.0.41 2026-11-04 补抓，0.1.0–0.1.1、UI 0.0.42 2026-11-16 补抓，0.1.2–0.1.4、UI 0.0.43–0.0.44 2026-12-02 补抓，0.1.5–0.1.7、UI 0.0.45–0.0.46 2026-12-22 补抓。zensical：https://github.com/zensical/zensical/releases ；ui：https://github.com/zensical/ui/releases 。每个版本的正文原样放在代码块里，不渲染外链图片。 -->

# Zensical 0.0.63–0.1.7 与 UI 0.0.31–0.0.46 发布说明（存档）

## zensical v0.0.63（2026-09-19）

<https://github.com/zensical/zensical/releases/tag/v0.0.63>

````markdown
## Summary

This version ensures pages containing snippets rebuild when source files change during local preview and excludes hidden files and directories from the generated site. It also fixes preview-site root redirects and returns proper 404 responses while preserving custom error pages.

Additionally, the [user interface] is updated to [v0.0.31], fixing empty submenus for sections containing only an index page and improving task list checkbox sizing and alignment in the modern theme. It also updates dependencies and adds 60 new icons across Lucide, Octicons, and Simple Icons.

[user interface]: https://github.com/zensical/ui
[v0.0.31]: https://github.com/zensical/ui/releases/tag/v0.0.31

## Changelog

### Bug fixes

- a771962 __ui__ – update ui to v0.0.31
- dfe8f94 __zensical__ – rebuild pages containing snippets on source changes (#950)
- d6cd5d5 __zensical__, __zensical-serve__ – append trailing slash to preview site root (#944)
- 2070bf1 __zensical__, __compat__ – don't add dotfiles to final site (#945)
````

## zensical v0.0.64（2026-09-22）

<https://github.com/zensical/zensical/releases/tag/v0.0.64>

````markdown
## Summary

Many of you have been waiting for this one: Zensical now includes native blog support. As a direct port of the Material for MkDocs blog plugin, it preserves the familiar configuration, metadata, URLs, archives, categories, authors, pagination, and more. We're happy to finally put it into your hands, with more flexible blogging functionality planned for the future.

## Changelog

### Features

- 5825381 __zensical__, __compat__, __ui__ – add `blog` plugin replacement

### Bug fixes

- a85875e __ui__ – update ui to v0.0.32
````

## zensical v0.0.65（2026-09-24）

<https://github.com/zensical/zensical/releases/tag/v0.0.65>

````markdown
## Summary

This version expands MkDocs compatibility with a native replacement for the `rss` plugin and support for mkdocstrings backlinks. Zensical can now generate RSS 2.0 and JSON Feed 1.1 feeds for created and updated pages. Python API documentation can also show which pages reference a documented object, with backlinks kept current across cached builds.

## Changelog

### Features

- e7876ab __zensical__, __compat__ – support mike's `version_selector` setting
- 25b95e9 __zensical__, __compat__ – support mkdocstrings' `enable_inventory` setting
- 0223fc9 __compat__ – support more macros settings
- acee89a __zensical__, __compat__ – support autorefs settings
- 0291923 __zensical__, __compat__ – support mkdocstrings backlinks
- c214988 __zensical__, __compat__ – add `rss` plugin replacement (#443)

### Bug fixes

- cf68f6d __zensical__, __compat__ – resolve source links to published post URLs (#966)
````

## zensical v0.0.66（2026-09-28）

<https://github.com/zensical/zensical/releases/tag/v0.0.66>

````markdown
## Summary

This version adds compatibility with `mkdocs-autoapi` and `mkdocs-api-autonav`, making it easier to document Python projects. These plugins discover modules and packages, generate API reference pages, and organize them in your site's navigation. They build on `mkdocstrings`, which renders the reference content from your code and docstrings, so you can skip manually creating a page for each module.

It also fixes responsive image URLs in raw HTML, ensures sitemaps include all published pages, and adds support for custom InlineHilite formatters configured through TOML.

Additionally, the [user interface is updated to v0.0.33](https://github.com/zensical/ui/releases/tag/v0.0.33), adding styling for `mkdocstrings` backlinks in both themes, restoring GLightbox styles after instant navigation, respecting custom Mermaid node label colors, and fixing the `/` search shortcut.

## Changelog

### Features

- b2f4de7 __zensical__, __compat__ – support mkdocs-autoapi and mkdocs-api-autonav plugins

### Bug fixes

- 3d8c0e2 __ui__ – update ui to v0.0.33
- 7be3d1d __compat__ – resolve custom inline formatters in TOML configuration (#980)
- e3099ab __zensical__, __compat__ – include all published pages in sitemap (#977)
- e24d0fc __compat__ – resolve raw HTML srcset URLs relative to Markdown source (#975)
````

## zensical v0.0.67（2026-09-30）

<https://github.com/zensical/zensical/releases/tag/v0.0.67>

````markdown
## Summary

Zensical now supports Material for MkDocs’ `social` plugin natively, generating social cards and Open Graph and Twitter metadata with bundled or custom layouts. This release also adds native `llmstxt` and `exclude` plugins for Markdown exports and file exclusions.

Additionally, the user interface is updated to [v0.0.34](https://github.com/zensical/ui/releases/tag/v0.0.34), adding a **Copy as Markdown** button.

## Changelog

### Features

- 9f9b25b __zensical__, __zensical-serve__, __compat__ – add `llmstxt` MkDocs plugin replacement
- f7596cf __zensical__, __compat__, __ui__ – add `social` MkDocs plugin replacement
- 4c2b8e2 __zensical__, __compat__ – add `exclude` MkDocs plugin replacement
- b324149 __compat__ – add `github-admonitions` MkDocs plugin replacement

### Bug fixes

- a55e52c __ui__ – update ui to v0.0.34
- f648bb3 __zensical__, __compat__ – respect custom templates for blog views (#990)
````

## zensical v0.0.68（2026-10-05）

<https://github.com/zensical/zensical/releases/tag/v0.0.68>

````markdown
## Summary

This version adds native replacements for the `audio` and `video` MkDocs plugins and improves compatibility with the `macros` plugin. The user interface is updated to [v0.0.35](https://github.com/zensical/ui/releases/tag/v0.0.35), bringing instant navigation to search results, consistent skip links, and corrected accessibility labels for overlays and progress indicators.

**Python 3.11 or newer is now required.** Support for Python 3.10 has been removed.

## Changelog

### Features

- 00fe88a __compat__ – add `audio` and `video` MkDocs plugin replacement

### Bug fixes

- 7662853 __ui__ – update ui to v0.0.35
- acee50c __zensical__, __compat__ – mirror `macros` plugin behavior more closely (#999)
````

## zensical v0.0.69（2026-10-08）

<https://github.com/zensical/zensical/releases/tag/v0.0.69>

````markdown
## Summary

This version adds MkDocs plugin replacements for `nav-weight` and `markdownextradata`, improves symlink watching, fixes minification crashes with Unicode, and preserves emojis in `llmstxt` exports.

The user interface is updated to [v0.0.36](https://github.com/zensical/ui/releases/tag/v0.0.36), improving navigation spacing and fixing instant navigation.

## Changelog

### Features

- 2225649 __zensical__, __compat__ – support mkdocs-nav-weight plugin
- 8e96dd1 __compat__ – support mkdocs-markdownextradata plugin

### Bug fixes

- 3f5f089 __zensical__ – preserve emojis in llmstxt output (#1019)
- 389ad14 __ui__ – update ui to v0.0.36
- b976a85 __zensical__, __compat__ – don't panic on multi-byte characters in HTML attribute values during minification (#1013)
- 7b22d2a __zensical-watch__, __compat__ – include all files from watched directory symlinks
- 4924fea __zensical__, __compat__ – handle symlinked files in watched dependencies (#1010)
````

## zensical v0.0.70（2026-10-12）

<https://github.com/zensical/zensical/releases/tag/v0.0.70>

````markdown
## Summary

Zensical now supports the `exclude_docs`, `draft_docs`, and `not_in_nav` settings from `mkdocs.yml` for excluding files, previewing drafts, and keeping pages out of automatic navigation.

Additionally, the user interface is updated to [v0.0.37](https://github.com/zensical/ui/releases/tag/v0.0.37), improving search accessibility and reliability, adding draft markers and discovery links for `llms.txt` and Markdown, and introducing **17 new icons**, including `:simple-zensical:`.

## Changelog

### Features

- 75995d9 __zensical__, __zensical-watch__, __compat__ – support `exclude_docs`, `draft_docs`, and `not_in_nav` settings

### Bug fixes

- 3d11502 __ui__ – update ui to v0.0.37
````

## zensical v0.0.71（2026-10-16）

<https://github.com/zensical/zensical/releases/tag/v0.0.71>

````markdown
## Summary

This version adds support for `mkdocs-include-markdown-plugin`. It also fixes social card rendering when palette colors are unset, prevents unnecessary restarts during file discovery, and reports oversized search fields more clearly.

## Changelog

### Features

- db5f22e __zensical__, __compat__ – support include-markdown plugin

### Bug fixes

- 7430b0c __zensical__, __compat__ – preserve social palette defaults for unset colors (#1041)
- 62a6e6b – build manylinux AArch64 wheel on native ARM runner (#1040)
- 812f06b __zensical__, __zensical-watch__, __compat__ – avoid false restarts during file discovery (#1035)
- 391e658 __zensical__ – reject oversized search fields during index construction
````

## zensical v0.0.72（2026-10-23）

<https://github.com/zensical/zensical/releases/tag/v0.0.72>

````markdown
## Summary

This version brings Zensical's behavior closely in line with MkDocs, with support for the privacy plugin and fixes to Markdown rendering, link handling, and project layouts.

Fenced code blocks now work by default, Markdown extension order is preserved with SuperFences, and links to Markdown pages can end with a trailing slash. HTML URL rewriting handles character references correctly while preserving surrounding quotes and whitespace. Overlapping documentation and theme directories and custom polyfill scripts are also handled correctly.

File watching is more reliable, and template edits made within the same second are now picked up.

Additionally, the user interface is updated to v0.0.38, and this release includes a security update to `rustls`.

## Changelog

### Features

- 581fc01 __zensical__, __compat__ – support privacy plugin

### Bug fixes

- 1dd7988 __zensical__, __compat__ – resolve HTML character references before rewriting URLs
- 3f3c8a7 __compat__ – normalize polyfill script entries (#1075)
- b37107b __compat__ – handle same second edits
- 967bfec __zensical__, __compat__ – restrict HTML URL rewriting to attribute values
- 47cf4da __zensical-watch__ – handle reused ext4 inode in watcher
- 878aaad __zensical__, __compat__ – retain overlapping documentation and theme sources
- 36fc72a __compat__ – preserve configured SuperFences extension order
- e0bf56d __zensical-watch__, __compat__ – ignore access events in watcher
- 7cfd5f6 __ui__ – update ui to v0.0.38
- 55186fb – patch `rustls` to mitigate security vulnerability
- dc85f5f __zensical__, __compat__ – support links to Markdown pages with a trailing slash
- 75bbdae __compat__ – support fenced code blocks by default
- d5086f1 __zensical__, __zensical-serve__, __compat__ – print all bound addresses when serving (#1050)
- b4a4804 __zensical__ – count search token positions for field limits (#1046)
````

## zensical v0.0.73（2026-10-26）

<https://github.com/zensical/zensical/releases/tag/v0.0.73>

````markdown
## Summary

This version fixes URL rewriting in the privacy plugin so assets loaded by JavaScript resolve correctly on nested pages and during local preview. It also corrects the nested list example included in newly created projects.

Additionally, the user interface is updated to v0.0.39, adding support for Mermaid 12 and improving scroll restoration when following anchor links, reloading pages, or navigating back and forward.

## Changelog

### Bug fixes

- d68bd2c __compat__ – nested list item has insufficient indent in bootstrapped project
- f039e8b __ui__ – update ui to v0.0.39
- 9d1b114 __zensical__, __compat__ – fix URL rewriting in the privacy plugin (#1080)
````

## zensical v0.0.74（2026-10-30）

<https://github.com/zensical/zensical/releases/tag/v0.0.74>

````markdown
## Summary

This version adds support for the `optimize` plugin and includes fixes for redirects, blog dates, validation settings, privacy downloads, and `llms.txt` output.

## Changelog

### Features

- df2ba1c __zensical__, __compat__ – support optimize plugin
- 91d4e31 __compat__, __docker__, __ui__ – source assets from `zensical-ui`

### Bug fixes

- e5aa684 – update ui to v0.0.41
- b4890c3 __zensical__, __compat__ – preserve query strings in internal redirects
- 7e0784a __zensical__, __compat__ – use configured locale for blog dates (#1097)
- 49132b7 __zensical__ – preserve images with URLs in llmstxt output (#1095)
- 6292939 __zensical__, __compat__ – support legacy validation setting and `relative_to_docs` value (#1060)
- 7bab4ef __zensical__, __compat__ – honor custom CA bundles in privacy downloads (#1089)
````

## zensical v0.1.0（2026-11-05）

<https://github.com/zensical/zensical/releases/tag/v0.1.0>

````markdown
## Zensical 0.1.0: one year in, and we're just getting started

Exactly one year ago today, we released the first version of Zensical. Today, Zensical reaches its 0.1.0 milestone.

This release closes the major remaining compatibility gaps with MkDocs, including support for many of its most widely used plugins. You can bring your existing MkDocs project to Zensical and continue using the workflows you're familiar with.

With 0.1.0, Zensical enters **beta for the next three months**. Thousands of projects already use it, and we expect it to work reliably in production. The beta period gives us time to gather feedback, address remaining issues, and continue refining the APIs and ecosystem. If all goes as expected, we plan to move to stable after those three months.

MkDocs compatibility has been essential to giving existing projects a path forward. It also gives us a foundation for what comes next. Our ambition is to build Zensical into a broader system for technical content: one that helps teams create, maintain, and publish across channels.

[**Studio**](https://zensical.org/studio/) brings project understanding into the editor, helping you work with connected content. [**Spark**](https://zensical.org/spark/) brings practitioners and organizations closer to our work and gives them a voice in Zensical's direction. Both are optional, and they help sustain the team behind Zensical. Zensical is and will always be free.

Thank you to everyone who has tried Zensical, reported issues, contributed, or shared what they need. This is the beginning of a much longer journey, and we're excited to build what comes next together.

## Changelog

### Bug fixes

- 340c3ac – update vulnerable dependencies
- d6fdf6e __zensical__, __compat__ – preserve configured and inherited static templates
- 0d8201a __zensical__, __compat__ – validate MkDocs-compatible configuration before building
- 3acbefe __zensical__, __compat__ – align extra template paths and warnings with MkDocs
- 1ccc67a __zensical__, __compat__ – match MkDocs extra script module inference
- ab99f8f __zensical__, __compat__ – align approved MkDocs URL configuration and page links
````

## zensical v0.1.1（2026-11-10）

<https://github.com/zensical/zensical/releases/tag/v0.1.1>

````markdown
## Summary

This release adds support for the `meta-descriptions` plugin and fixes issues with `llms.txt` references and table-reader indentation.

The [user interface](https://github.com/zensical/ui/releases/tag/v0.0.42) includes fixes for instant previews, search, code copying, scrolling, and navigation, along with 182 new icons.

The development server has received security improvements covering request validation, redirects, symlinks, and connection limits. It remains a **preview server** and is not intended for production use.

## Changelog

### Features

- a417516 __zensical__, __compat__ – support meta-descriptions plugin

### Bug fixes

- 29a30ce – update ui to v0.0.42
- 08a1397 __zensical__, __compat__ – resolve autorefs before HTML->Markdown conversion for llmstxt (#1141)
- d777212 __zensical-serve__ – reject control characters in response headers
- 4704b6d __zensical-serve__ – bound slow server connections
- 167fb9c __zensical__ – omit livereload body from HEAD responses
- d69cfd2 __zensical-serve__ – block external path redirects
- b948bb0 __zensical-serve__ – limit WebSocket frame and message sizes
- 64de31c __zensical__, __compat__ – prevent output symlink escapes
- af3cb16 __zensical-serve__ – clean up disconnected websocket clients
- eb0e232 __zensical__, __zensical-serve__ – validate preview hosts and websocket origins
- 158df1b __zensical-serve__ – validate HTTP request framing
- 5ee8670 __zensical-serve__ – prevent static file symlink escapes
- 0dc285f __compat__ – fix indentation for table-reader contents (#1130)
````

## zensical v0.1.2（2026-11-17）

<https://github.com/zensical/zensical/releases/tag/v0.1.2>

````markdown
## Summary

This version updates `rustix` and `soupsieve` to address security advisories and adds support for the `llmstxt` preprocessing function, giving authors more control over the content generated for language models. It also corrects links to blog posts in excerpts and archives, fixes bracket escaping in edit URLs, and prevents meta descriptions from being escaped twice.

## Changelog

### Features

- 1ca5e19 __zensical__, __compat__ – support llmstxt preprocess function (#1151)

### Bug fixes

- e4464e0 – update rustix for security advisory
- 6215eb6 __zensical__, __compat__ – fix links to blog posts in excerpts and archives (#1157)
- d763230 – upgrade soupsieve to address security advisory
- bdc091a __zensical__, __compat__ – escape brackets when joining edit URIs (#1147)
- 3a2be94 __zensical__, __compat__ – avoid double escaping meta descriptions
````

## zensical v0.1.3（2026-11-20）

<https://github.com/zensical/zensical/releases/tag/v0.1.3>

````markdown
## Summary

This version adds support for the `git-revision-date-localized` plugin. For previews behind a reverse proxy, `zensical serve` now accepts the `--external-origin` option to allow specific proxy URLs. It also correctly decodes escaped HTML entities in `llms.txt`, avoids redundant dependency watches under `docs/`, updates the UI to v0.0.43, and refreshes Docker runtime dependencies and checks.

## Changelog

### Features

- b92e62c __zensical__, __compat__ – support git-revision-date-localized plugin
- 4ccd8c8 __zensical__, __zensical-serve__, __compat__ – allow explicit reverse proxy origins in serve mode (#1150)

### Bug fixes

- 1006a7b __zensical__, __compat__ – correctly decode escaped HTML entities in llms.txt output (#1180)
- 813ae8c – update ui to v0.0.43
- a40cc67 __compat__, __docker__ – update Docker runtime dependencies and checks
- 586cde9 __zensical__ – avoid redundant dependency watches under docs (#1168)
````

## zensical v0.1.4（2026-11-27）

<https://github.com/zensical/zensical/releases/tag/v0.1.4>

````markdown
## Summary

This version fixes Git revision dates and edit links on Windows, corrects escaped ampersands in `llms.txt`, and prevents long whitespace runs from stalling link validation. It also prevents oversized icons in Firefox Reader View, addresses a stack overflow when parsing nested `blob:` URLs, and updates Rust dependencies and Docker security packages. Additionally, the user interface is updated to v0.0.44, improving search breadcrumb contrast and adding 35 new icons.

## Changelog

### Bug fixes

- dc4aaf7 __compat__ – avoid quadratic scan of whitespace runs in reference collector
- c1ecc6e – update ui to v0.0.44
- 8bee4d2 __compat__ – hide inline icons and emoji from reader view
- cc80b37 __zensical__, __compat__ – unescape ampersands in link destinations in llmstxt output (#1192)
- 858b116 __docker__ – require patched Alpine OpenSSL packages
- c4d55b1 __compat__ – avoid Windows backslashes in edit URIs (#1187)
- a76d3c3 __zensical__ – fix Git revision dates on Windows (#1184)
- 2a9ade1 – update url to address nested blob URL stack overflow
````

## zensical v0.1.5（2026-12-02）

<https://github.com/zensical/zensical/releases/tag/v0.1.5>

````markdown
## Summary

This version adds support for the `git-authors` plugin and fixes file watching when editors replace files atomically, preventing false change reports and repeated rebuilds.

## Changelog

### Features

- 6705775 __zensical__, __compat__ – support git-authors plugin

### Bug fixes

- 67d17f5 – skip security scans on master builds
- 92841da __zensical-watch__ – refresh file IDs after atomic replacement to prevent misreported changes and rebuild loops (#1205)
````

## zensical v0.1.6（2026-12-08）

<https://github.com/zensical/zensical/releases/tag/v0.1.6>

````markdown
## Summary

This version brings relative navigation paths more closely in line with MkDocs and improves reporting of missing images, file discovery errors, and watcher failures. File watching now handles files disappearing during scans, and the git-authors plugin uses less memory. It also adds `git` and `pngquant` to the Docker image and updates the UI to 0.0.45.

## Changelog

### Bug fixes

- 3dcf2f8 – update ui to v0.0.45
- 4d8329d __zensical__, __compat__ – normalize relative paths in `nav` like MkDocs (#1217)
- 9deb4b3 __zensical-watch__ – ignore files that disappear during watcher scans
- 53b1564 __zensical__, __compat__ – report images that do not exist in the documentation (#1216)
- 73de01d __zensical__, __zensical-watch__, __compat__ – propagate file discovery and watcher failures (#1209)
- 2cd59ec __zensical__ – reduce memory used by the git-authors plugin (#1212)
- 85f3464 __docker__ – add `git` and `pngquant` to `Dockerfile` (#1219)
````

## zensical v0.1.7（2026-12-17）

<https://github.com/zensical/zensical/releases/tag/v0.1.7>

````markdown
## Summary

This version adds a native replacement for [`mkdocs-jupyter`], bringing Jupyter notebooks to Zensical. Using your existing plugin configuration, you can publish notebooks alongside your Markdown documentation, including saved outputs, or execute them at build time. Code cells, execution prompts, tables, plots, equations and error messages integrate with both the `modern` and `classic` themes, including syntax highlighting, copy buttons and support for light and dark color schemes.

We've also fixed explicit navigation links to blog posts, preserved `noscript` content during HTML minification, and resolved an issue that could prevent the preview server from restarting after configuration changes. The RSS plugin now generates excerpts from rendered page content and warns when shallow Git repositories may produce incorrect publication dates. The `git-authors` plugin now correctly handles Windows paths in `ignore_commits`.

Finally, we've updated the [user interface] to [v0.0.46], improving keyboard accessibility for mobile navigation and search, and adding 19 new icons. Lucide gains 18 icons, including `table-dictionary`, `folder-box`, `shield-arrow-right-enter`, `user-question-mark`, `clock-x`, `big-wave`, `volcano` and `duck`.

[`mkdocs-jupyter`]: https://github.com/danielfrg/mkdocs-jupyter
[user interface]: https://github.com/zensical/ui
[v0.0.46]: https://github.com/zensical/ui/releases/tag/v0.0.46

## Changelog

### Features

- e0d3051 __compat__ – render Jupyter cells as native code blocks
- 00c8a37 __zensical__, __compat__ – support jupyter plugin

### Bug fixes

- 6d847a1 – update ui to v0.0.46
- 1e50ae6 – allow Docker releases with security scan findings
- 075bd1a __zensical__, __compat__ – truncate rss description from rendered contents (#1245)
- ed67cf4 __zensical__, __compat__ – release preview server port before restarting (#1247)
- 55a4eaf __zensical__, __compat__ – warn about shallow repositories in rss plugin (#1246)
- 915b316 __zensical__ – preserve `noscript` content during HTML minification (#1249)
- 00ddf3e __zensical__, __compat__ – resolve explicit navigation links to blog posts (#1240)
- c2925ec __zensical__, __compat__ – handle Windows paths in git-authors' `ignore_commits`
````

## ui v0.0.31（2026-09-19）

<https://github.com/zensical/ui/releases/tag/v0.0.31>

````markdown
## Summary

This version fixes empty submenus for sections containing only an index page and improves task list checkbox sizing and alignment in the modern theme. It also updates dependencies and adds 60 new icons across Lucide, Octicons, and Simple Icons.

## Changelog

### Features

- 8b631ab __ui__ – update dependencies

### Bug fixes

- ec2adfb __ui__, __templates__ – omit empty submenus for section index pages (#228)

### Refactorings

- 81a9000 __ui__, __modern__ – improve rendering of task lists
````

## ui v0.0.32（2026-09-22）

<https://github.com/zensical/ui/releases/tag/v0.0.32>

````markdown
## Summary

This version adds native blog templates and redesigns the modern post sidebar with improved author and metadata layouts, configurable icons, and refined link states. The classic theme remains unchanged.

## Changelog

### Features

- 948e990 __ui__, __modern__, __templates__ – make blog icons configurable
- 96e4237 __ui__, __modern__ – redesign modern blog sidebar
- 0b52392 __ui__, __modern__, __templates__ – add native blog templates

### Bug fixes

- 91c4f52 __ui__, __scripts__ – skip search highlighting when no terms remain (#235)
````

## ui v0.0.33（2026-09-28）

<https://github.com/zensical/ui/releases/tag/v0.0.33>

````markdown
## Summary

This version adds styling for `mkdocstrings` backlinks in both the `modern` and `classic` themes. It also restores GLightbox styles after instant navigation, respects custom Mermaid node label colors, and fixes the `/` search shortcut.

## Changelog

### Features

- a406071 __ui__, __classic__, __modern__ – autorefs backlinks

### Bug fixes

- 49cc6da __ui__, __scripts__ – restore GLightbox styles after instant navigation (#243)
- caa15db __ui__, __scripts__ – honor Mermaid node label color overrides (#241)
- 2ba6c99 __ui__, __scripts__ – claim `/` key when opening search
````

## ui v0.0.34（2026-09-30）

<https://github.com/zensical/ui/releases/tag/v0.0.34>

````markdown
## Summary

This version adds `content.action.copy`, allowing users to copy the down-leveled Markdown of the page. Dependencies have been updated, including Preact 11, adding 12 icons.

## Changelog

### Features

- 8fa545c __ui__, __classic__, __modern__, __scripts__, __templates__ – add copy-as-markdown button for llmstxt plugin
````

## ui v0.0.35（2026-10-05）

<https://github.com/zensical/ui/releases/tag/v0.0.35>

````markdown
## Summary

Search results now use instant navigation, avoiding full page reloads and repeated search index loading. Skip links consistently target page content, and ARIA naming for overlays and progress indicators has been corrected.

## Changelog

### Bug fixes

- d5354e6 __ui__, __scripts__ – use instant navigation for search results (#252)
- be6b7c5 __ui__, __templates__ – use a consistent skip link target (#250)
- 5e34ab8 __ui__, __templates__ – correct ARIA naming on overlay and progress indicator
````

## ui v0.0.36（2026-10-08）

<https://github.com/zensical/ui/releases/tag/v0.0.36>

````markdown
## Summary

This version polishes navigation styling and fixes a regression in instant navigation.

## Changelog

### Bug fixes

- 352c211 __ui__, __modern__ – add spacing after code symbols in nav/breadcrumbs (#260)
- 8b183c3 __ui__, __scripts__ – ignore anchors without href in instant navigation (#256)
````

## ui v0.0.37（2026-10-12）

<https://github.com/zensical/ui/releases/tag/v0.0.37>

````markdown
## Summary

This version improves search accessibility with better keyboard navigation, focus handling, labels, and status announcements. Search initialization and error handling are also more robust.

It also brings support for draft documents, with _draft_ markers now having consistent styling in both themes. Pages gain discovery links for `llms.txt` and Markdown alternatives when available. Dependencies are updated, with **17 new icons** added, including `:simple-zensical:`.

## Changelog

### Features

- 6d87cbc __ui__, __classic__, __modern__ – add some light styling to draft markers

### Bug fixes

- 2a04bab __ui__, __scripts__ – improve search accessibility and result rendering
- c912822 __ui__, __scripts__ – update search client rendering and keyboard handling
- d6669ba __ui__, __templates__ – add "describedby" and "alternate" links as per llms.txt spec (#264)
````

## ui v0.0.38（2026-10-20）

<https://github.com/zensical/ui/releases/tag/v0.0.38>

````markdown
## Summary

This version improves header accessibility, restores ellipsis for long words in the table of contents while preserving multiline entries, and fixes text colors in Mermaid state diagram notes.

It also adds **26 new Lucide icons**, updates dependencies, and removes a vulnerable CSS build dependency.

## Changelog

### Bug fixes

- 1bb03fd __ui__, __scripts__ – use theme colors for Mermaid state diagram note text (#273)
- 061104c __ui__, __classic__, __modern__, __templates__ – use hidden text for header toggle labels (#274)
- d61af50 __ui__, __classic__, __modern__ – restore ellipsis for long ToC words while preserving wrapping (#271)
````

## ui v0.0.39（2026-10-26）

<https://github.com/zensical/ui/releases/tag/v0.0.39>

````markdown
## Summary

This version adds support for **Mermaid 12**, with updated diagram styling and consistent colors across light and dark themes. It also improves anchor handling and scroll restoration, bringing reloads and history navigation closer to native browser behavior and fixing unexpected jumps during rapid Back and Forward navigation.

It also adds **16 new icons** and updates dependencies.

## Changelog

### Features

- f2e8d02 __ui__, __scripts__ – add support for Mermaid 12 (#259)

### Bug fixes

- b60e016 __ui__, __scripts__ – align scroll restoration with native navigation (#284)
- 8f4636d __ui__, __scripts__ – detect repeated anchor links before updating history (#279)
- 7ae2ea9 __ui__, __scripts__ – prevent stale scroll writes during rapid history navigation (#279)
- ce8a1f5 __ui__, __scripts__ – restore saved scroll positions when returning to fragments
- 09824ed __ui__, __scripts__ – clear cached anchors when navigating without a fragment
- 67bf3d0 __ui__, __scripts__ – prevent stale tracking updates during instant navigation (#279)
````

## ui v0.0.40（2026-10-27）

<https://github.com/zensical/ui/releases/tag/v0.0.40>

````markdown
## Summary

This version introduces `zensical-ui`, a Python package containing Zensical's templates, browser assets, and icons. It prepares the UI to ship separately from Zensical’s native wheels, allowing future releases to reduce their package sizes.

The package includes prebuilt assets and supports editable installs for local UI development.

## Changelog

### Features

- b9019fb __ui__, __tools__ – package templates as `zensical-ui`
````

## ui v0.0.41（2026-10-30）

<https://github.com/zensical/ui/releases/tag/v0.0.41>

````markdown
## Summary

This version fixes tag filtering in search, correctly escapes page descriptions, and ensures image galleries only show images for the active color scheme.

## Changelog

### Bug fixes

- 2382910 __ui__, __scripts__ – only show images for current theme variant in glightbox slides (#296)
- bcdd0f9 __ui__, __templates__ – escape HTML descriptions (site and front-matter)
- 280ff5a __ui__, __scripts__ – correct off-by-one error in bitmap negation (#293)
````

## ui v0.0.42（2026-11-10）

<https://github.com/zensical/ui/releases/tag/v0.0.42>

````markdown
## Summary

This version fixes freezes when using instant previews on pages with many links and preserves scroll position when loading additional search results. Overflowing navigation tabs now fade at their edges to indicate that more tabs are available. It also fixes code copying, unwanted scrolling when selecting code lines, scrollbar overlap with the floating table of contents, and outdated-version warnings on page load. Dependencies have been updated, unused type dependencies removed, and 182 new icons added.

## Changelog

### Features

- c94958c __ui__ – updated Lucide icons

### Bug fixes

- 40d3e29 __ui__, __templates__ – resolve relative URL in outdated version banner (#306)
- 40c5c4e __ui__, __scripts__ – preserve scroll position when loading search results (#307)
- 3fca0ec __ui__, __scripts__ – cache sitemap for instant previews (#308)
- 9dd9aa8 __ui__, __scripts__ – ignore unrelated wrapper IDs when copying code (#304)
- fb8c5a9 __ui__, __modern__ – keep code scrollbars below the floating table of contents (#301)
- 8a03f25 __ui__, __classic__, __modern__, __scripts__ – indicate overflowing navigation tabs (#295)
- ed594fb __ui__, __scripts__ – preserve scroll position when selecting code lines (#300)
````

## ui v0.0.43（2026-11-19）

<https://github.com/zensical/ui/releases/tag/v0.0.43>

````markdown
## Summary

This version adds assets for the `git-revision-date-localized` plugin, updates dependencies and icons, and makes thin scrollbars consistent across navigation and search. It also adds RSS feed discovery links and fixes Windows path normalization in build manifests.

## Changelog

### Features

- 8a70650 __ui__ – update dependencies and add new icons
- 6e53957 __ui__, __scripts__, __templates__, __tools__ – add assets for git-revision-date-localized plugin

### Bug fixes

- f9072e0 __ui__, __modern__, __scripts__ – use consistent thin scrollbars in navigation and search (#320)
- f9d550e __tools__ – normalize all backslashes in build manifest paths
- aa2a202 __ui__, __templates__ – add alternate links for rss feeds (#314)
````

## ui v0.0.44（2026-11-27）

<https://github.com/zensical/ui/releases/tag/v0.0.44>

````markdown
## Summary

This version improves search breadcrumb contrast, adds a name attribute to the search input, and prevents oversized page action icons in Firefox Reader View while preserving accessible labels. It also updates dependencies and adds 35 new icons.

## Changelog

### Features

- 90d4f9c __ui__ – update dependencies and add new icons

### Bug fixes

- bd35047 __ui__, __scripts__ – improve search breadcrumb contrast (#325)
- 2dde16d __ui__, __scripts__ – add name attribute to search input (#324)
- 85cdd59 __ui__, __templates__ – hide page action icons from reader view (#326)
````

## ui v0.0.45（2026-12-08）

<https://github.com/zensical/ui/releases/tag/v0.0.45>

````markdown
## Summary

This version adds new icons and updates dependencies. Mermaid math labels now inherit text colors, code annotations stay above following content during transitions, and scrollbars for tables and display equations follow the theme.

## Changelog

### Features

- 315ebfd __ui__ – update dependencies and add new icons

### Bug fixes

- fe598b2 __ui__, __scripts__ – inherit Mermaid math label colors (#336)
- 635ef92 __ui__, __modern__ – keep code annotations above following content during transitions (#335)
- d27636d __ui__, __classic__, __modern__ – theme scrollbars for tables and display equations (#334)
````

## ui v0.0.46（2026-12-17）

<https://github.com/zensical/ui/releases/tag/v0.0.46>

````markdown
## Summary

This version brings native styling for Jupyter notebooks to both the `modern` and  `classic` themes. Code cells blend seemlessly into the surrounding documentation, sharing the appearance and functionality of regular code blocks, including syntax highlighting and copy buttons. Execution prompts, cell tags, tables, plots, equations and error messages are styled consistently with the rest of the theme, with support for light and dark color schemes.

We've also improved keyboard accessibility. The navigation drawer and search can now be opened using the keyboard, closed navigation drawers no longer receive focus, and pressing Escape closes the drawer and returns focus to its toggle button.

This release adds 19 new icons. Lucide gains new icons for users and access control (`user-question-mark`, `user-round-question-mark`, `shield-arrow-right-enter`), data and organization (`table-dictionary`, `folder-box`), status indicators (`clock-x`, `circle-dollar-sign-off`, `circle-small-off`, `circles-small`), as well as `big-wave`, `duck`, `egg-crack`, `hammer-ball-peen`, `house-crack-ground`, `leather`, `trowel`, `volcano` and `wardrobe`. Simple Icons adds the Turbopack logo. The existing Mountain, Mountain Snow and Apache icons have also been updated.

Finally, we've updated our build dependencies, including the upgrade to Sass 2, and addressed security advisories affecting `css-what`.

## Changelog

### Features

- aeafd53 __ui__ – update dependencies and add new icons
- 3a3f479 __ui__, __classic__, __modern__, __scripts__ – integrate Jupyter cells with native code blocks

### Bug fixes

- 13ce6e8 __ui__, __classic__, __modern__, __scripts__ – make mobile search button keyboard accessible
- ead7c7b __ui__ – upgrade `css-what` to address security advisories
- 3355737 __ui__, __classic__, __modern__, __scripts__ – prevent closed mobile navigation from receiving keyboard focus (#345)
````
