# OpenTag – Bookmark Manager

## Summary

Search, tag and organize bookmarks with local rules or optional AI. Edit in bulk, find duplicates and restore removed bookmarks.

## Description

Bookmark management is not about building a write-only folder tree—it is a personal lightweight knowledge index built for low-cost recall and long-term maintenance.

OpenTag is a local-first bookmark manager for Chrome and Edge. Instead of forcing you to maintain deep nested folders, OpenTag automatically indexes your bookmarks, lets you recall any page in seconds, and keeps your library clean over time. Bookmark search and default tagging work offline without an account or API key.

🔍 Instant Quick Search (Built for Recall)
• Press Ctrl + Shift + F (Control + Shift + F on macOS) on any normal web page to summon a translucent frosted-glass search overlay
• Customize overlay opacity and switch tabs to dismiss it. When the overlay is unavailable, the shortcut opens a search page for bookmarks, web pages, images and videos by default. You can turn this off in shortcut settings.
• Click the extension icon to open search and choose Bookmark Manager to organize your library. Bookmark mode always runs locally.
• Home, Bookmark Manager and Quick Search share a 7-day local cache for high-resolution icons by default. Only visible icons trigger lookups. Icon Horse logs the domain and your IP. Below 256 px, OpenTag also checks icon0, which limits requests by IP. Neither receives search terms or bookmark titles. Turn this off in Customize home → Layout → Icons.
• By default, web, image and video searches send your query only on submission. If you enable suggestions, the selected engine receives text as you type and returns suggestions.
• Search across titles, tags, categories, domains, notes, and folders—with #tag filtering plus Chinese Pinyin & initials support
• Ranked by recency and usage frequency; press Enter to open, or hold ⌘ / Ctrl + Enter (or click) to copy the full URL directly

🏷️ Effortless Indexing & Smart Tagging
• Offline tagging learns common tags and categories from domains, folders and title keywords in your library. Built-in rules work even with few examples
• Optional AI tagging via any OpenAI Chat Completions-compatible endpoint—extracts specific tags, search terms (aliases, acronyms, use cases), and summaries
• Review manual suggestions before saving. Background tagging is optional. OpenTag remembers domain consent for routine model requests

🧹 Long-Term Bookmark Governance
• Dedicated Untagged queue with multi-folder and tag filters, bulk editing, and tag/category renaming & merging
• Find similar tags and tags used only once. Optional AI review suggests synonyms and abbreviations. Check how many bookmarks a merge affects before applying it
• Group bookmarks by domain to audit your library at a glance; Duplicate Finder ignores common tracking parameters and selects redundant copies in one click
• Local Recycle Bin keeps bookmarks removed via OpenTag recoverable at any time
• Optional Tab Manager to search, bookmark, or close duplicate tabs in the current window

🔒 Local-First Privacy & Bilingual UI
• Works alongside native browser bookmarks without altering your existing folder structure; tags, notes, and Recycle Bin stay stored locally
• Full English and Simplified Chinese UI with language-aware tagging prompts, switchable anytime in Settings → General
• When you bookmark a page using OpenTag, it can read up to 400 characters from the page description, heading and selected text locally if it has access. You can turn this off in settings. Background tagging never reads page content
• Only your configured and authorized AI service receives tagging data. OpenTag asks separately each time you send a page excerpt or run an AI tag review. Reviews share only tag names and usage counts

Notes: Shortcuts can be customized in your browser. Back up your bookmarks before bulk edits, as edits and deletions modify real browser bookmarks. Tags, notes, and Recycle Bin data stay local to this browser profile and are removed on uninstall. New API keys are session-only by default.
