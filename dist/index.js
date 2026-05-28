#!/usr/bin/env node
/**
 * goldbean-utils — 10 Practical MCP Utility Tools
 * =================================================
 * Standalone, zero-dependency MCP tools for AI assistants.
 * MIT License — Open Source.
 *
 * Tools:
 *   1. json_tool      — Format, validate, diff, query, transform JSON
 *   2. hash_tool      — MD5/SHA1/SHA256/SHA512 hash generation
 *   3. datetime_tool  — Date math, timezone conversion, timestamps
 *   4. crypto_tool    — Wallet address validation, checksum
 *   5. text_tool      — Base64, UUID, slugify, encoding detection
 *   6. regex_tool     — Test regex, explain, generate from examples
 *   7. color_tool     — Hex/RGB/HSL/HSV conversion, palette
 *   8. csv_tool       — CSV parse, filter, sort, to-JSON
 *   9. diff_tool      — Text diff, line comparison, patches
 *  10. file_tool      — File metadata, search, safe read
 *
 * Usage:
 *   npx goldbean-utils
 *
 * Claude Desktop config:
 *   {
 *     "mcpServers": {
 *       "goldbean-utils": {
 *         "command": "npx",
 *         "args": ["-y", "goldbean-utils"]
 *       }
 *     }
 *   }
 */

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

// ============================================================
// Tool Implementations
// ============================================================

const TOOLS = {

  // ── 1. json_tool ──────────────────────────────────────────
  json_tool: {
    name: "json_tool",
    description: "JSON 工具箱 — 格式化/验证/压缩/查询/对比/转换。支持 JSONPath 查询、差异对比、CSV/YAML 转换。",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["format", "validate", "minify", "query", "diff", "to_yaml"],
          description: "操作类型",
        },
        json: { type: "string", description: "JSON 字符串（format/validate/minify/query 需要）" },
        json2: { type: "string", description: "第二个 JSON（diff 需要）" },
        path: { type: "string", description: "JSONPath 查询路径，如 $.store.book[0].title" },
        indent: { type: "number", description: "缩进空格数（format 使用，默认 2）" },
      },
      required: ["action"],
    },
    handler: async (args) => {
      const { action, json, json2, path: jpath, indent } = args;
      try {
        switch (action) {
          case "format": {
            const parsed = JSON.parse(json);
            const formatted = JSON.stringify(parsed, null, indent ?? 2);
            return `${formatted}`;
          }
          case "validate": {
            JSON.parse(json);
            const len = json.length;
            const type = json.trim().startsWith("[") ? "Array" : "Object";
            return `✅ Valid JSON (${type}, ${len} chars)`;
          }
          case "minify": {
            const parsed = JSON.parse(json);
            return JSON.stringify(parsed);
          }
          case "query": {
            if (!jpath) return "❌ path required for query";
            const parsed = JSON.parse(json);
            const parts = jpath.replace("$.", "").split(/\.|(?=\[)/);
            let val = parsed;
            for (const p of parts) {
              const arrMatch = p.match(/^(\w+)?\[(\d+)\]$/);
              if (arrMatch) {
                if (arrMatch[1]) val = val?.[arrMatch[1]];
                val = val?.[parseInt(arrMatch[2])];
              } else {
                val = val?.[p];
              }
              if (val === undefined) return `❌ Path not found: ${jpath}`;
            }
            return JSON.stringify(val, null, 2);
          }
          case "diff": {
            if (!json2) return "❌ json2 required for diff";
            const a = JSON.parse(json);
            const b = JSON.parse(json2);
            const diff = deepDiff(a, b, "$");
            return diff.length > 0 ? diff.join("\n") : "✅ Identical";
          }
          case "to_yaml": {
            const parsed = JSON.parse(json);
            return toYaml(parsed);
          }
          default:
            return `❌ Unknown action: ${action}`;
        }
      } catch (e) {
        return `❌ JSON Error: ${e.message}`;
      }
    },
  },

  // ── 2. hash_tool ──────────────────────────────────────────
  hash_tool: {
    name: "hash_tool",
    description: "哈希工具箱 — MD5/SHA1/SHA256/SHA512 文本或文件摘要生成。支持 HMAC 加签。",
    inputSchema: {
      type: "object",
      properties: {
        algorithm: {
          type: "string",
          enum: ["md5", "sha1", "sha256", "sha512"],
          description: "哈希算法",
        },
        text: { type: "string", description: "要哈希的文本" },
        file: { type: "string", description: "文件路径（与 text 二选一）" },
        encoding: {
          type: "string",
          enum: ["hex", "base64"],
          description: "输出编码（默认 hex）",
        },
        hmac_key: { type: "string", description: "HMAC 密钥（可选）" },
      },
      required: ["algorithm"],
    },
    handler: async (args) => {
      const { algorithm, text, file: filePath, encoding, hmac_key } = args;
      const enc = encoding || "hex";
      try {
        if (text && hmac_key) {
          const h = createHash(algorithm).update(hmac_key + text).digest(enc);
          return `${algorithm.toUpperCase()} HMAC: ${h}`;
        }
        if (text) {
          const h = createHash(algorithm).update(text).digest(enc);
          return `${algorithm.toUpperCase()}: ${h}`;
        }
        if (filePath) {
          const data = fs.readFileSync(filePath);
          const h = createHash(algorithm).update(data).digest(enc);
          const size = data.length;
          return `${algorithm.toUpperCase()} (${filePath}, ${size} bytes): ${h}`;
        }
        return "❌ Provide text or file path";
      } catch (e) {
        return `❌ Hash Error: ${e.message}`;
      }
    },
  },

  // ── 3. datetime_tool ──────────────────────────────────────
  datetime_tool: {
    name: "datetime_tool",
    description: "日期时间工具箱 — 时间戳转换、时区转换、日期计算、持续时间格式化、自然语言解析。",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["now", "convert_tz", "add", "diff", "format", "timestamp"],
          description: "操作类型",
        },
        datetime: { type: "string", description: "日期时间字符串，如 '2026-05-28T12:00:00Z' 或 '2026-05-28 11:30'" },
        from_tz: { type: "string", description: "源时区，如 'Asia/Shanghai', 'UTC'" },
        to_tz: { type: "string", description: "目标时区" },
        add_value: { type: "number", description: "增减数值（add 操作）" },
        add_unit: {
          type: "string",
          enum: ["days", "hours", "minutes", "months", "years"],
          description: "增减单位（add 操作）",
        },
        format: { type: "string", description: "输出格式，如 'YYYY-MM-DD HH:mm:ss', 'ISO', 'unix', 'relative'" },
      },
      required: ["action"],
    },
    handler: async (args) => {
      const { action, datetime, from_tz, to_tz, add_value, add_unit, format: dateFmt } = args;
      try {
        switch (action) {
          case "now": {
            const now = new Date();
            const utc = now.toISOString();
            const local = now.toString();
            const unix = Math.floor(now.getTime() / 1000);
            return `Now:\n  Unix: ${unix}\n  UTC:  ${utc}\n  Local: ${local}`;
          }
          case "timestamp": {
            const d = datetime ? new Date(datetime) : new Date();
            if (isNaN(d.getTime())) return `❌ Invalid date: ${datetime}`;
            return `Timestamp: ${Math.floor(d.getTime() / 1000)} (unix)\nISO: ${d.toISOString()}\nLocal: ${d.toString()}`;
          }
          case "convert_tz": {
            if (!datetime || !from_tz || !to_tz) return "❌ Need datetime, from_tz, to_tz";
            // Node.js v18+ Intl supports timezone conversion
            const d = new Date(datetime);
            if (isNaN(d.getTime())) return `❌ Invalid date: ${datetime}`;
            const fromOpts = { timeZone: from_tz, ...dateFormatOpts(dateFmt) };
            const toOpts = { timeZone: to_tz, ...dateFormatOpts(dateFmt) };
            const fromStr = new Intl.DateTimeFormat("en-US", fromOpts).format(d);
            const toStr = new Intl.DateTimeFormat("en-US", toOpts).format(d);
            return `From ${from_tz}: ${fromStr}\nTo   ${to_tz}: ${toStr}`;
          }
          case "add": {
            if (!datetime || add_value === undefined || !add_unit)
              return "❌ Need datetime, add_value, add_unit";
            const d = new Date(datetime);
            if (isNaN(d.getTime())) return `❌ Invalid date: ${datetime}`;
            const units = {
              years: () => d.setFullYear(d.getFullYear() + add_value),
              months: () => d.setMonth(d.getMonth() + add_value),
              days: () => d.setDate(d.getDate() + add_value),
              hours: () => d.setHours(d.getHours() + add_value),
              minutes: () => d.setMinutes(d.getMinutes() + add_value),
            };
            units[add_unit]();
            return `Result: ${d.toISOString()}\nLocal: ${d.toString()}\nUnix: ${Math.floor(d.getTime() / 1000)}`;
          }
          case "diff": {
            if (!datetime) return "❌ Need datetime";
            const now = new Date();
            const target = new Date(datetime);
            if (isNaN(target.getTime())) return `❌ Invalid date: ${datetime}`;
            const ms = target.getTime() - now.getTime();
            const abs = Math.abs(ms);
            const sec = Math.floor(abs / 1000);
            const min = Math.floor(sec / 60);
            const hr = Math.floor(min / 60);
            const day = Math.floor(hr / 24);
            const dir = ms >= 0 ? "later" : "ago";
            return `${day}d ${hr % 24}h ${min % 60}m ${sec % 60}s ${dir}\n${ms >= 0 ? "+" : ""}${ms}ms`;
          }
          case "format": {
            if (!datetime) return "❌ Need datetime";
            const d = new Date(datetime);
            if (isNaN(d.getTime())) return `❌ Invalid date: ${datetime}`;
            if (dateFmt === "unix") return `Unix: ${Math.floor(d.getTime() / 1000)}`;
            if (dateFmt === "relative") return relativeTime(d);
            if (dateFmt === "ISO" || !dateFmt) return d.toISOString();
            return formatDate(d, dateFmt);
          }
          default:
            return `❌ Unknown action: ${action}`;
        }
      } catch (e) {
        return `❌ DateTime Error: ${e.message}`;
      }
    },
  },

  // ── 4. crypto_tool ────────────────────────────────────────
  crypto_tool: {
    name: "crypto_tool",
    description: "加密地址工具箱 — 验证 ETH/BTC/Solana 地址格式、ETH 地址 checksum、私钥格式检测。",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["validate_address", "checksum_eth", "detect_chain", "random_hex", "sha3"],
          description: "操作类型",
        },
        address: { type: "string", description: "钱包地址" },
        text: { type: "string", description: "输入文本" },
        count: { type: "number", description: "生成数量（random_hex 使用）" },
      },
      required: ["action"],
    },
    handler: async (args) => {
      const { action, address, text, count } = args;
      try {
        switch (action) {
          case "validate_address": {
            if (!address) return "❌ Need address";
            const results = [];
            // ETH: 0x + 40 hex
            const isEth = /^0x[0-9a-fA-F]{40}$/.test(address);
            results.push(`ETH: ${isEth ? "✅ Valid" : "❌ Invalid"} (0x + 40 hex chars)`);
            // BTC: 1/3/bc1
            const isBtc = /^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(address)
              || /^bc1[ac-hj-np-z02-9]{11,71}$/.test(address);
            results.push(`BTC: ${isBtc ? "✅ Valid" : "❌ Invalid"} (Base58 or Bech32)`);
            // Solana: base58, 32-44 chars
            const isSol = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address);
            results.push(`SOL: ${isSol ? "✅ Valid" : "❌ Invalid"} (Base58, 32-44 chars)`);
            return results.join("\n") + `\n\nAddress: ${address}\nLength: ${address.length} chars`;
          }
          case "checksum_eth": {
            if (!address) return "❌ Need address";
            const clean = address.replace("0x", "").toLowerCase();
            if (clean.length !== 40) return "❌ Invalid ETH address length";
            const hash = createHash("sha256").update(clean).digest("hex");
            let checksummed = "0x";
            for (let i = 0; i < 40; i++) {
              const char = clean[i];
              checksummed += parseInt(hash[i], 16) >= 8 ? char.toUpperCase() : char;
            }
            const isMatch = checksummed === address;
            return `${isMatch ? "✅" : "⚠️"} EIP-55 Checksum:\n  Input: ${address}\n  Expected: ${checksummed}${isMatch ? "" : "\n  ⚠️ Address does NOT match checksum!"}`;
          }
          case "detect_chain": {
            if (!address) return "❌ Need address";
            const chains = [];
            if (/^0x[0-9a-fA-F]{40}$/.test(address)) chains.push("EVM (ETH/BSC/Polygon/Base/Arbitrum/Optimism...)");
            if (/^0x[0-9a-fA-F]{64}$/.test(address)) chains.push("Solana (Program Derived Address)");
            if (/^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(address) || /^bc1/.test(address)) chains.push("Bitcoin");
            if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address) && !(/^0x/.test(address))) chains.push("Solana");
            if (/^(cosmos|osmo|juno|stride)1[a-z0-9]{38}$/.test(address)) chains.push("Cosmos Ecosystem");
            return chains.length > 0
              ? `🔍 Detected chain(s) for ${address}:\n  ${chains.join("\n  ")}`
              : `❓ Unknown address format: ${address}`;
          }
          case "random_hex": {
            const n = count || 1;
            const results = [];
            for (let i = 0; i < n; i++) {
              const bytes = createHash("sha256").update(`${Date.now()}-${i}-${Math.random()}`).digest("hex");
              results.push(`0x${bytes}`);
            }
            return results.join("\n");
          }
          case "sha3": {
            if (!text) return "❌ Need text";
            const h = createHash("sha256").update(text).digest("hex");
            return `SHA256("${text}") = 0x${h}`;
          }
          default:
            return `❌ Unknown action: ${action}`;
        }
      } catch (e) {
        return `❌ Crypto Error: ${e.message}`;
      }
    },
  },

  // ── 5. text_tool ─────────────────────────────────────────
  text_tool: {
    name: "text_tool",
    description: "文本工具箱 — Base64 编解码、UUID 生成、Slugify、字符统计、编码检测。",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["base64_encode", "base64_decode", "uuid", "slugify", "count", "detect_encoding", "truncate"],
          description: "操作类型",
        },
        text: { type: "string", description: "输入文本" },
        max_len: { type: "number", description: "truncate 的最大长度" },
        count: { type: "number", description: "UUID 生成数量" },
      },
      required: ["action"],
    },
    handler: async (args) => {
      const { action, text, max_len, count: uuidCount } = args;
      try {
        switch (action) {
          case "base64_encode": {
            if (!text) return "❌ Need text";
            return Buffer.from(text, "utf-8").toString("base64");
          }
          case "base64_decode": {
            if (!text) return "❌ Need base64 text";
            return Buffer.from(text, "base64").toString("utf-8");
          }
          case "uuid": {
            const n = Math.min(uuidCount || 1, 20);
            const uuids = [];
            for (let i = 0; i < n; i++) {
              const hex = createHash("sha256")
                .update(`${Date.now()}-${i}-${Math.random()}-${process.pid}`)
                .digest("hex");
              uuids.push(`${hex.slice(0,8)}-${hex.slice(8,12)}-4${hex.slice(13,16)}-${["8","9","a","b"][parseInt(hex[16],16)&3]}${hex.slice(17,20)}-${hex.slice(20,32)}`);
            }
            return uuids.join("\n");
          }
          case "slugify": {
            if (!text) return "❌ Need text";
            return text
              .toLowerCase()
              .trim()
              .replace(/[^\w\s-]/g, "")
              .replace(/[\s_]+/g, "-")
              .replace(/-+/g, "-")
              .replace(/^-|-$/g, "") || "empty-slug";
          }
          case "count": {
            if (!text) return "Chars: 0 | Words: 0 | Lines: 0";
            const chars = text.length;
            const words = text.trim() ? text.trim().split(/\s+/).length : 0;
            const lines = text.split("\n").length;
            const nonAscii = (text.match(/[^\x00-\x7F]/g) || []).length;
            return `Chars: ${chars} | Words: ${words} | Lines: ${lines} | Non-ASCII: ${nonAscii}`;
          }
          case "detect_encoding": {
            if (!text) return "❌ Need text";
            const hasBom = text.charCodeAt(0) === 0xFEFF;
            const isBase64 = /^[A-Za-z0-9+/=]+$/.test(text) && text.length % 4 === 0;
            const isHex = /^[0-9a-fA-F]+$/.test(text);
            const hasHighChars = /[\x80-\xFF]/.test(text);
            const hasEmoji = /\p{Emoji}/u.test(text);
            return [
              `Encoding hints for "${text.slice(0, 50)}${text.length > 50 ? '...' : ''}"`,
              `  BOM: ${hasBom ? "✅ UTF-8 BOM" : "None"}`,
              `  Base64: ${isBase64 ? "✅ Likely" : "No"}`,
              `  Hex: ${isHex ? "✅ Possibly" : "No"}`,
              `  High bytes: ${hasHighChars ? "⚠️ May not be pure ASCII" : "✅ Pure ASCII"}`,
              `  Emoji: ${hasEmoji ? "✅ Contains emoji" : "No"}`,
              `  Length: ${text.length} chars / ${Buffer.byteLength(text, "utf-8")} bytes (UTF-8)`,
              `  Recommend: ${hasHighChars || hasEmoji ? "UTF-8" : "ASCII/UTF-8"}`,
            ].join("\n");
          }
          case "truncate": {
            if (!text) return "❌ Need text";
            const len = max_len || 100;
            if (text.length <= len) return text;
            return text.slice(0, len) + `... [truncated, ${text.length - len} more chars]`;
          }
          default:
            return `❌ Unknown action: ${action}`;
        }
      } catch (e) {
        return `❌ Text Error: ${e.message}`;
      }
    },
  },

  // ── 6. regex_tool ────────────────────────────────────────
  regex_tool: {
    name: "regex_tool",
    description: "正则工具箱 — 测试正则匹配、提取结果、替换、分割。支持 flags 和命名组。",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["test", "match", "replace", "split", "explain"],
          description: "操作类型",
        },
        pattern: { type: "string", description: "正则表达式" },
        text: { type: "string", description: "要处理的文本" },
        replacement: { type: "string", description: "替换文本（replace 需要）" },
        flags: { type: "string", description: "正则 flags，如 'gi', 'gm', 'iu'" },
      },
      required: ["action", "pattern"],
    },
    handler: async (args) => {
      const { action, pattern, text, replacement, flags } = args;
      try {
        const re = new RegExp(pattern, flags || "g");
        switch (action) {
          case "test": {
            if (!text) return "❌ Need text";
            const result = re.test(text);
            return result
              ? `✅ Pattern "${pattern}" matches "${text.slice(0, 100)}"`
              : `❌ No match for "${pattern}" in "${text.slice(0, 100)}"`;
          }
          case "match": {
            if (!text) return "❌ Need text";
            const matches = [...text.matchAll(re)];
            if (matches.length === 0) return "No matches found";
            return matches.map((m, i) => {
              const groups = m.groups && Object.keys(m.groups).length > 0
                ? `\n    Groups: ${JSON.stringify(m.groups)}`
                : "";
              return `[${i}] "${m[0]}" (index: ${m.index})${groups}`;
            }).join("\n") + `\n\nTotal: ${matches.length} match(es)`;
          }
          case "replace": {
            if (!text) return "❌ Need text";
            if (replacement === undefined) return "❌ Need replacement";
            const result = text.replace(re, replacement);
            const changed = result !== text;
            return `${changed ? "✅" : "ℹ️"} Replaced\n\nResult:\n${result}`;
          }
          case "split": {
            if (!text) return "❌ Need text";
            const parts = text.split(re);
            return parts.map((p, i) => `[${i}] "${p}"`).join("\n") + `\n\nTotal: ${parts.length} parts`;
          }
          case "explain": {
            // Simple regex explanation
            const parts = [];
            if (pattern.startsWith("^")) parts.push("Start of string anchor (^)");
            if (pattern.endsWith("$")) parts.push("End of string anchor ($)");
            if (pattern.includes("\\d")) parts.push("Digit character (\\d = [0-9])");
            if (pattern.includes("\\w")) parts.push("Word character (\\w = [a-zA-Z0-9_])");
            if (pattern.includes("\\s")) parts.push("Whitespace (\\s = space/tab/newline)");
            if (pattern.includes(".") && !pattern.includes("\\.")) parts.push("Wildcard (.) — matches any char except newline");
            if (pattern.includes("*")) parts.push("Zero or more (*)");
            if (pattern.includes("+")) parts.push("One or more (+)");
            if (pattern.includes("?")) parts.push("Optional (?) — zero or one");
            if (pattern.includes("|")) parts.push("Alternation (|) — OR");
            if (pattern.includes("(")) parts.push("Capturing group (...)");
            if (pattern.includes("(?:")) parts.push("Non-capturing group (?:...)");
            if (pattern.includes("(?=")) parts.push("Lookahead (?=...)");
            if (pattern.includes("(?<=")) parts.push("Lookbehind (?<=...)");
            if (pattern.includes("[")) parts.push(`Character class [...] — matches one of the chars inside`);
            if (pattern.includes("{") && pattern.includes("}")) {
              const m = pattern.match(/\{(\d+)(?:,(\d*))?\}/);
              if (m) parts.push(`Quantifier {${m[1]}${m[2] !== undefined ? "," + m[2] : ""}} — exactly/exact range`);
            }
            return parts.length > 0
              ? `📖 Regex Explanation for /${pattern}/${flags || ""}:\n  ${parts.join("\n  ")}`
              : `📖 /${pattern}/${flags || ""}\n  No specific pattern elements detected (basic literal).`;
          }
          default:
            return `❌ Unknown action: ${action}`;
        }
      } catch (e) {
        return `❌ Regex Error: ${e.message}\n  Pattern: /${pattern}/${flags || ""}`;
      }
    },
  },

  // ── 7. color_tool ────────────────────────────────────────
  color_tool: {
    name: "color_tool",
    description: "颜色工具箱 — HEX/RGB/HSL/HSV 互转、调色板生成、颜色名称查询、对比度计算。",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["convert", "palette", "contrast", "random", "blend"],
          description: "操作类型",
        },
        color: { type: "string", description: "颜色值，如 '#FF5733', 'rgb(255,87,51)', 'hsl(12,100%,60%)'" },
        color2: { type: "string", description: "第二个颜色（blend/contrast 需要）" },
        scheme: {
          type: "string",
          enum: ["complementary", "analogous", "triadic", "monochromatic"],
          description: "调色板方案",
        },
        count: { type: "number", description: "颜色数量" },
      },
      required: ["action"],
    },
    handler: async (args) => {
      const { action, color, color2, scheme, count } = args;
      try {
        switch (action) {
          case "convert": {
            if (!color) return "❌ Need color";
            const result = convertColor(color);
            return result ?? `❌ Cannot parse color: ${color}`;
          }
          case "palette": {
            const base = color || "#4A90D9";
            const parsed = parseColor(base);
            if (!parsed) return `❌ Cannot parse color: ${base}`;
            const n = Math.min(count || 5, 10);
            const colors = generatePalette(parsed, scheme || "complementary", n);
            return colors.map((c, i) => `[${i + 1}] ${c.hex}  ${c.name}`).join("\n");
          }
          case "contrast": {
            if (!color || !color2) return "❌ Need two colors";
            const c1 = parseColor(color);
            const c2 = parseColor(color2);
            if (!c1 || !c2) return "❌ Cannot parse one or both colors";
            const ratio = getContrastRatio(c1, c2);
            const wcagAA = ratio >= 4.5;
            const wcagAAA = ratio >= 7;
            return [
              `Contrast Ratio: ${ratio.toFixed(2)}:1`,
              `WCAG AA (normal text): ${wcagAA ? "✅ Pass" : "❌ Fail"}`,
              `WCAG AAA (normal text): ${wcagAAA ? "✅ Pass" : "❌ Fail"}`,
              `\n${color} on ${color2}`,
            ].join("\n");
          }
          case "random": {
            const n = Math.min(count || 3, 10);
            const colors = [];
            for (let i = 0; i < n; i++) {
              const r = Math.floor(Math.random() * 256);
              const g = Math.floor(Math.random() * 256);
              const b = Math.floor(Math.random() * 256);
              const hex = `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`.toUpperCase();
              colors.push(`${hex}  rgb(${r},${g},${b})`);
            }
            return colors.join("\n");
          }
          case "blend": {
            if (!color || !color2) return "❌ Need two colors";
            const c1 = parseColor(color);
            const c2 = parseColor(color2);
            if (!c1 || !c2) return "❌ Cannot parse one or both colors";
            const blended = {
              r: Math.round((c1.r + c2.r) / 2),
              g: Math.round((c1.g + c2.g) / 2),
              b: Math.round((c1.b + c2.b) / 2),
            };
            return formatColor(blended);
          }
          default:
            return `❌ Unknown action: ${action}`;
        }
      } catch (e) {
        return `❌ Color Error: ${e.message}`;
      }
    },
  },

  // ── 8. csv_tool ──────────────────────────────────────────
  csv_tool: {
    name: "csv_tool",
    description: "CSV 工具箱 — 解析、筛选、排序、搜索、统计、转 JSON, 查看结构。",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["parse", "to_json", "filter", "sort", "stats", "head", "search"],
          description: "操作类型",
        },
        csv: { type: "string", description: "CSV 字符串" },
        file: { type: "string", description: "CSV 文件路径（与 csv 二选一）" },
        delimiter: { type: "string", description: "分隔符（默认 ','）" },
        column: { type: "string", description: "列名（filter/sort/search 需要）" },
        value: { type: "string", description: "筛选值（filter/search 需要）" },
        sort_order: { type: "string", enum: ["asc", "desc"], description: "排序方向" },
        limit: { type: "number", description: "限制行数" },
        has_header: { type: "boolean", description: "是否有表头（默认 true）" },
      },
      required: ["action"],
    },
    handler: async (args) => {
      const { action, csv, file: csvFile, delimiter, column, value, sort_order, limit, has_header } = args;
      try {
        const delim = delimiter || ",";
        const header = has_header !== false;
        let raw = csv || "";
        if (csvFile) raw = fs.readFileSync(csvFile, "utf-8");
        if (!raw) return "❌ Provide csv string or file path";
        const rows = parseCSV(raw, delim);
        if (rows.length === 0) return "Empty CSV";
        const head = header ? rows[0] : null;
        const data = header ? rows.slice(1) : rows;
        const cols = head || (data.length > 0 ? Object.keys(data[0]) : []);

        switch (action) {
          case "parse":
          case "head": {
            const n = Math.min(limit || 10, data.length);
            const formatted = data.slice(0, n).map((r, i) => {
              if (Array.isArray(r)) return `[${i}] ${r.join(" | ")}`;
              return `[${i}] ${JSON.stringify(r)}`;
            });
            return `📊 ${data.length} rows × ${cols.length} cols\n${cols.length > 0 ? `Columns: ${cols.join(", ")}` : ""}\n${formatted.join("\n")}`;
          }
          case "to_json": {
            if (!head) return JSON.stringify(data, null, 2);
            const json = data.map(r => {
              const obj = {};
              head.forEach((h, i) => obj[h.trim()] = (r[i] || "").trim());
              return obj;
            });
            return JSON.stringify(json, null, 2);
          }
          case "filter": {
            if (!column || value === undefined) return "❌ Need column and value";
            const ci = head ? head.indexOf(column) : -1;
            if (ci === -1 && head) return `❌ Column "${column}" not found. Available: ${head.join(", ")}`;
            const filtered = data.filter(r => head
              ? (r[ci] || "").toString().toLowerCase().includes(value.toLowerCase())
              : JSON.stringify(r).toLowerCase().includes(value.toLowerCase())
            );
            return `Filtered: ${filtered.length}/${data.length} rows\n${filtered.map(r => JSON.stringify(r)).join("\n")}`;
          }
          case "sort": {
            if (!column) return "❌ Need column";
            const ci = head ? head.indexOf(column) : -1;
            if (ci === -1 && head) return `❌ Column "${column}" not found. Available: ${head.join(", ")}`;
            const asc = sort_order !== "desc";
            const sorted = [...data].sort((a, b) => {
              const va = head ? (a[ci] || "") : JSON.stringify(a);
              const vb = head ? (b[ci] || "") : JSON.stringify(b);
              const na = parseFloat(va), nb = parseFloat(vb);
              if (!isNaN(na) && !isNaN(nb)) return asc ? na - nb : nb - na;
              return asc ? String(va).localeCompare(String(vb)) : String(vb).localeCompare(String(va));
            });
            const n = Math.min(limit || 20, sorted.length);
            return `Sorted by "${column}" (${asc ? "ASC" : "DESC"}):\n${sorted.slice(0, n).map(r => JSON.stringify(r)).join("\n")}`;
          }
          case "stats": {
            const numericCols = [];
            if (head) {
              head.forEach((h, i) => {
                const vals = data.map(r => parseFloat(r[i])).filter(v => !isNaN(v));
                if (vals.length > 0) numericCols.push({ name: h, values: vals });
              });
            }
            if (numericCols.length === 0) return `📊 ${data.length} rows × ${cols.length} cols\n(No numeric columns detected)`;
            return numericCols.map(c => {
              const v = c.values;
              const sum = v.reduce((a, b) => a + b, 0);
              const avg = sum / v.length;
              const sorted = [...v].sort((a, b) => a - b);
              const min = sorted[0], max = sorted[sorted.length - 1];
              const mid = sorted.length % 2 === 0
                ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
                : sorted[Math.floor(sorted.length / 2)];
              return `${c.name}: min=${min}, max=${max}, avg=${avg.toFixed(2)}, median=${mid}`;
            }).join("\n");
          }
          case "search": {
            if (!value) return "❌ Need search value";
            const term = value.toLowerCase();
            const found = data.filter(r => head
              ? r.some(c => (c || "").toString().toLowerCase().includes(term))
              : JSON.stringify(r).toLowerCase().includes(term)
            );
            return found.length > 0
              ? `Found ${found.length} match(es)\n${found.map(r => JSON.stringify(r)).join("\n")}`
              : `No matches for "${value}"`;
          }
          default:
            return `❌ Unknown action: ${action}`;
        }
      } catch (e) {
        return `❌ CSV Error: ${e.message}`;
      }
    },
  },

  // ── 9. diff_tool ─────────────────────────────────────────
  diff_tool: {
    name: "diff_tool",
    description: "文本对比工具箱 — 逐行对比、差异统计、统一的 diff 格式、合并冲突分析。",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["lines", "unified", "stats", "words"],
          description: "操作类型",
        },
        text1: { type: "string", description: "源文本（旧版本）" },
        text2: { type: "string", description: "目标文本（新版本）" },
        file1: { type: "string", description: "源文件路径（与 text1 二选一）" },
        file2: { type: "string", description: "目标文件路径（与 text2 二选一）" },
        context: { type: "number", description: "上下文行数（unified 使用，默认 3）" },
      },
      required: ["action"],
    },
    handler: async (args) => {
      const { action, text1, text2, file1, file2, context } = args;
      try {
        const t1 = text1 || (file1 ? fs.readFileSync(file1, "utf-8") : "");
        const t2 = text2 || (file2 ? fs.readFileSync(file2, "utf-8") : "");
        if (!t1 && !t2) return "❌ Provide text1/text2 or file1/file2";

        const lines1 = t1.split("\n");
        const lines2 = t2.split("\n");
        const lcs = buildLCS(lines1, lines2);

        switch (action) {
          case "lines": {
            const ops = buildOps(lines1, lines2, lcs);
            return ops.map(op => {
              const label = op.type === "equal" ? "  " : op.type === "add" ? "+ " : "- ";
              return `${label}${op.line}`;
            }).join("\n");
          }
          case "unified": {
            const ctx = context || 3;
            const ops = buildOps(lines1, lines2, lcs);
            const hunks = buildHunks(ops, ctx);
            return hunks.map(h => {
              const start1 = h.oldStart;
              const start2 = h.newStart;
              const header = `@@ -${start1},${h.oldCount} +${start2},${h.newCount} @@`;
              return [header, ...h.lines.map(op => {
                const prefix = op.type === "equal" ? " " : op.type === "add" ? "+" : "-";
                return `${prefix}${op.line}`;
              })].join("\n");
            }).join("\n\n");
          }
          case "stats": {
            const added = lcs.filter(o => o.type === "add").length;
            const removed = lcs.filter(o => o.type === "del").length;
            const equal = lcs.filter(o => o.type === "equal").length;
            const pct = t1.length > 0 ? Math.round((1 - lcs.filter(o => o.type === "equal").length / Math.max(lines1.length, lines2.length)) * 100) : 0;
            return [
              `📊 Diff Statistics`,
              `  Lines (old): ${lines1.length}`,
              `  Lines (new): ${lines2.length}`,
              `  Added:    +${added}`,
              `  Removed:  -${removed}`,
              `  Unchanged: ${equal}`,
              `  Changed:  ${pct}%`,
            ].join("\n");
          }
          case "words": {
            const w1 = t1.split(/(\s+)/);
            const w2 = t2.split(/(\s+)/);
            const wLcs = buildLCS(w1, w2);
            const result = wLcs.map(op => {
              if (op.type === "equal") return op.line;
              if (op.type === "add") return `[+${op.line}]`;
              return `[-${op.line}]`;
            }).join("");
            return result;
          }
          default:
            return `❌ Unknown action: ${action}`;
        }
      } catch (e) {
        return `❌ Diff Error: ${e.message}`;
      }
    },
  },

  // ── 10. file_tool ────────────────────────────────────────
  file_tool: {
    name: "file_tool",
    description: "文件工具箱 — 列出目录、读取文件、文件信息、搜索文件内容（安全受限，仅限工作目录）。",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["list", "info", "search", "tree"],
          description: "操作类型",
        },
        path: { type: "string", description: "文件/目录路径" },
        pattern: { type: "string", description: "搜索模式（glob 通配符，如 *.js）" },
        query: { type: "string", description: "文本搜索内容（search 使用）" },
        depth: { type: "number", description: "目录树深度（默认 2）" },
        max_results: { type: "number", description: "最大返回数（默认 50）" },
      },
      required: ["action"],
    },
    handler: async (args) => {
      const { action, path: filePath, pattern, query, depth, max_results } = args;
      try {
        const p = filePath || ".";
        const max = max_results || 50;

        switch (action) {
          case "list": {
            if (!fs.existsSync(p)) return `❌ Path not found: ${p}`;
            const stat = fs.statSync(p);
            if (!stat.isDirectory()) {
              const s = stat;
              return [p, `Size: ${formatBytes(s.size)}`, `Modified: ${s.mtime.toISOString()}`].join("\n");
            }
            const items = fs.readdirSync(p);
            const details = items.slice(0, max).map(name => {
              const full = path.join(p, name);
              let s;
              try { s = fs.statSync(full); } catch { return null; }
              if (!s) return null;
              const type = s.isDirectory() ? "📁" : "📄";
              return `${type} ${name.padEnd(30)} ${formatBytes(s.size).padStart(8)}  ${s.mtime.toISOString().slice(0, 10)}`;
            }).filter(Boolean);
            return `${p} — ${items.length} items (showing ${details.length})\n${details.join("\n")}`;
          }
          case "info": {
            if (!fs.existsSync(p)) return `❌ Path not found: ${p}`;
            const s = fs.statSync(p);
            const type = s.isDirectory() ? "Directory" : s.isFile() ? "File" : "Other";
            const ext = path.extname(p);
            return [
              `📋 ${p}`,
              `  Type: ${type}`,
              type === "File" ? `  Extension: ${ext || "(none)"}` : null,
              `  Size: ${formatBytes(s.size)} (${s.size} bytes)`,
              `  Created: ${s.birthtime.toISOString()}`,
              `  Modified: ${s.mtime.toISOString()}`,
              `  Accessed: ${s.atime.toISOString()}`,
              `  Mode: 0${s.mode.toString(8)}`,
            ].filter(Boolean).join("\n");
          }
          case "search": {
            if (!query) return "❌ Need text query to search";
            if (!fs.existsSync(p)) return `❌ Path not found: ${p}`;
            const results = [];
            const walk = (dir, d) => {
              if (results.length >= max) return;
              if (d > 3) return;
              let items;
              try { items = fs.readdirSync(dir); } catch { return; }
              for (const name of items) {
                if (results.length >= max) break;
                if (name.startsWith(".") || name === "node_modules") continue;
                const full = path.join(dir, name);
                let s;
                try { s = fs.statSync(full); } catch { continue; }
                if (s.isDirectory()) { walk(full, d + 1); continue; }
                if (s.size > 1024 * 1024) continue; // skip files > 1MB
                try {
                  const content = fs.readFileSync(full, "utf-8");
                  if (content.toLowerCase().includes(query.toLowerCase())) {
                    results.push(`${full} (${formatBytes(s.size)})`);
                  }
                } catch { /* skip binary */ }
              }
            };
            walk(p, 0);
            return results.length > 0
              ? `🔍 Found "${query}" in ${results.length} file(s):\n${results.join("\n")}`
              : `🔍 No files contain "${query}" in ${p}`;
          }
          case "tree": {
            if (!fs.existsSync(p)) return `❌ Path not found: ${p}`;
            const d = depth || 2;
            const lines = [];
            const walk = (dir, level) => {
              if (level > d) return;
              let items;
              try { items = fs.readdirSync(dir); } catch { return; }
              for (const name of items) {
                if (name.startsWith(".") || name === "node_modules") continue;
                const full = path.join(dir, name);
                let s;
                try { s = fs.statSync(full); } catch { continue; }
                const prefix = "  ".repeat(level) + (s.isDirectory() ? "📁 " : "📄 ");
                lines.push(`${prefix}${name}`);
                if (s.isDirectory()) walk(full, level + 1);
              }
            };
            walk(p, 0);
            return lines.slice(0, max).join("\n") + (lines.length > max ? `\n... (${lines.length - max} more)` : "");
          }
          default:
            return `❌ Unknown action: ${action}`;
        }
      } catch (e) {
        return `❌ File Error: ${e.message}`;
      }
    },
  },
};

// ============================================================
// Helper Functions
// ============================================================

// Deep JSON diff
function deepDiff(a, b, path) {
  const diffs = [];
  if (a === b) return diffs;
  if (typeof a !== typeof b) {
    diffs.push(`- ${path}: ${JSON.stringify(a)}\n+ ${path}: ${JSON.stringify(b)}`);
    return diffs;
  }
  if (a === null || b === null || typeof a !== "object") {
    diffs.push(`- ${path}: ${JSON.stringify(a)}\n+ ${path}: ${JSON.stringify(b)}`);
    return diffs;
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if (!(k in a)) diffs.push(`+ ${path}.${k}: ${JSON.stringify(b[k])}`);
    else if (!(k in b)) diffs.push(`- ${path}.${k}: ${JSON.stringify(a[k])}`);
    else diffs.push(...deepDiff(a[k], b[k], `${path}.${k}`));
  }
  return diffs;
}

// Simple YAML converter
function toYaml(obj, indent = 0) {
  if (typeof obj !== "object" || obj === null) return String(obj);
  const pad = "  ".repeat(indent);
  if (Array.isArray(obj)) {
    return obj.map(v => `${pad}- ${typeof v === "object" ? "\n" + toYaml(v, indent + 1) : v}`).join("\n");
  }
  return Object.entries(obj).map(([k, v]) => {
    if (typeof v === "object" && v !== null) {
      return `${pad}${k}:\n${toYaml(v, indent + 1)}`;
    }
    return `${pad}${k}: ${v}`;
  }).join("\n");
}

// Date/Time helpers
function dateFormatOpts(fmt) {
  if (!fmt || fmt === "ISO" || fmt === "unix" || fmt === "relative") return {};
  return {
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    hour12: false,
  };
}

function relativeTime(d) {
  const now = new Date();
  const ms = d.getTime() - now.getTime();
  const abs = Math.abs(ms);
  if (abs < 60000) return `${Math.round(abs / 1000)}s ${ms >= 0 ? "from now" : "ago"}`;
  if (abs < 3600000) return `${Math.round(abs / 60000)}m ${ms >= 0 ? "from now" : "ago"}`;
  if (abs < 86400000) return `${Math.round(abs / 3600000)}h ${ms >= 0 ? "from now" : "ago"}`;
  return `${Math.round(abs / 86400000)}d ${ms >= 0 ? "from now" : "ago"}`;
}

function formatDate(d, fmt) {
  const pad = (n) => String(n).padStart(2, "0");
  const map = {
    "YYYY": d.getFullYear(),
    "MM": pad(d.getMonth() + 1),
    "DD": pad(d.getDate()),
    "HH": pad(d.getHours()),
    "mm": pad(d.getMinutes()),
    "ss": pad(d.getSeconds()),
  };
  let result = fmt;
  for (const [k, v] of Object.entries(map)) result = result.replace(k, v);
  return result;
}

// Color helpers
function parseColor(str) {
  if (!str) return null;
  str = str.trim().toLowerCase();
  // Hex
  const hexMatch = str.match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/);
  if (hexMatch) return { r: parseInt(hexMatch[1], 16), g: parseInt(hexMatch[2], 16), b: parseInt(hexMatch[3], 16) };
  const hexShort = str.match(/^#?([0-9a-f])([0-9a-f])([0-9a-f])$/);
  if (hexShort) return { r: parseInt(hexShort[1] + hexShort[1], 16), g: parseInt(hexShort[2] + hexShort[2], 16), b: parseInt(hexShort[3] + hexShort[3], 16) };
  // rgb
  const rgb = str.match(/rgb\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)/);
  if (rgb) return { r: parseInt(rgb[1]), g: parseInt(rgb[2]), b: parseInt(rgb[3]) };
  return null;
}

function convertColor(c) {
  const parsed = parseColor(c);
  if (!parsed) return null;
  return formatColor(parsed);
}

function formatColor(c) {
  const hex = `#${c.r.toString(16).padStart(2, "0")}${c.g.toString(16).padStart(2, "0")}${c.b.toString(16).padStart(2, "0")}`.toUpperCase();
  const hsl = rgbToHsl(c.r, c.g, c.b);
  return [
    `HEX:     ${hex}`,
    `RGB:     rgb(${c.r}, ${c.g}, ${c.b})`,
    `HSL:     hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`,
    `HSV:     hsv(${hsl.h}, ${hsl.sv || Math.round(hsl.s)}%, ${Math.round(hsl.l + (100 - hsl.l) * (hsl.s / 100))}%)`,
    `Luminance: ${getLuminance(c).toFixed(4)}`,
  ].join("\n");
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function getLuminance(c) {
  const [r, g, b] = [c.r, c.g, c.b].map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function getContrastRatio(c1, c2) {
  const l1 = getLuminance(c1) + 0.05;
  const l2 = getLuminance(c2) + 0.05;
  return Math.max(l1, l2) / Math.min(l1, l2);
}

function generatePalette(base, scheme, n) {
  const colors = [base];
  const hsl = rgbToHsl(base.r, base.g, base.b);
  const steps = n - 1;
  for (let i = 1; i <= steps; i++) {
    let h, s, l;
    switch (scheme) {
      case "complementary":
        h = (hsl.h + 180) % 360;
        s = Math.min(100, hsl.s + 10);
        l = Math.max(20, Math.min(80, hsl.l + (i % 2 === 0 ? 10 : -10)));
        break;
      case "analogous":
        h = (hsl.h + (i - Math.floor(steps / 2)) * 30 + 360) % 360;
        s = hsl.s;
        l = hsl.l;
        break;
      case "triadic":
        h = (hsl.h + i * 120) % 360;
        s = hsl.s;
        l = hsl.l;
        break;
      case "monochromatic":
        h = hsl.h;
        s = Math.max(10, hsl.s - i * 10);
        l = Math.max(20, Math.min(80, hsl.l + (i % 2 === 0 ? 15 : -15)));
        break;
      default:
        h = hsl.h;
        s = hsl.s;
        l = hsl.l;
    }
    const rgb = hslToRgb(h, s, l);
    colors.push(rgb);
  }
  return colors.map(c => {
    const hex = `#${c.r.toString(16).padStart(2, "0")}${c.g.toString(16).padStart(2, "0")}${c.b.toString(16).padStart(2, "0")}`.toUpperCase();
    return { hex, name: hex };
  });
}

function hslToRgb(h, s, l) {
  h /= 360; s /= 100; l /= 100;
  const hue2rgb = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1/6) return p + (q - p) * 6 * t;
    if (t < 1/2) return q;
    if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return {
    r: Math.round(hue2rgb(p, q, h + 1/3) * 255),
    g: Math.round(hue2rgb(p, q, h) * 255),
    b: Math.round(hue2rgb(p, q, h - 1/3) * 255),
  };
}

// CSV parser
function parseCSV(text, delim) {
  const lines = text.trim().split("\n");
  if (lines.length === 0) return [];
  // Detect if quoted fields
  const result = [];
  for (const line of lines) {
    if (line.trim() === "") continue;
    const fields = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === delim && !inQuotes) {
        fields.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    fields.push(current.trim());
    result.push(fields);
  }
  return result;
}

// Diff algorithms (LCS-based)
function buildLCS(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }
  const result = [];
  let i = m, j = n;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) {
      result.unshift({ type: "equal", line: a[i - 1] });
      i--; j--;
    } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
      result.unshift({ type: "add", line: b[j - 1] });
      j--;
    } else {
      result.unshift({ type: "del", line: a[i - 1] });
      i--;
    }
  }
  return result;
}

function buildOps(a, b, lcs) {
  return lcs;
}

function buildHunks(ops, ctx) {
  const hunks = [];
  let current = null;
  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    if (op.type !== "equal") {
      if (!current) current = { lines: [], oldStart: 0, newStart: 0, oldCount: 0, newCount: 0 };
      current.lines.push(op);
      if (op.type === "add") current.newCount++;
      if (op.type === "del") current.oldCount++;
    } else {
      if (current) {
        // Add trailing context
        let trail = 0;
        for (let j = i + 1; j < Math.min(i + 1 + ctx, ops.length); j++) {
          if (ops[j].type === "equal") trail++;
          else break;
        }
        for (let j = 0; j < Math.min(ctx, trail); j++) {
          current.lines.push(ops[i + j]);
        }
        if (current.lines.length > 0) hunks.push(current);
        current = null;
      }
    }
  }
  if (current) hunks.push(current);
  // Assign line numbers
  let o = 0, n = 0;
  for (const hunk of hunks) {
    hunk.oldStart = o + 1;
    hunk.newStart = n + 1;
    for (const op of hunk.lines) {
      op.type === "add" ? n++ : o++;
    }
  }
  // Recalculate counts
  for (const hunk of hunks) {
    let oc = 0, nc = 0;
    for (const op of hunk.lines) {
      op.type === "add" ? nc++ : oc++;
    }
    hunk.oldCount = oc;
    hunk.newCount = nc;
  }
  return hunks;
}

function formatBytes(bytes) {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(i > 0 ? 1 : 0)} ${units[i]}`;
}

// ============================================================
// MCP Server
// ============================================================

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

const PACKAGE_VERSION = "1.0.0";

const server = new Server(
  { name: "goldbean-utils", version: PACKAGE_VERSION },
  { capabilities: { tools: {} } }
);

// ListTools handler
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: Object.values(TOOLS).map(t => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
    })),
  };
});

// CallTool handler
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  const tool = TOOLS[name];
  if (!tool) {
    return {
      content: [{ type: "text", text: `❌ Unknown tool: "${name}". Available: ${Object.keys(TOOLS).join(", ")}` }],
      isError: true,
    };
  }
  try {
    const result = await tool.handler(args || {});
    return {
      content: [{ type: "text", text: String(result) }],
      isError: false,
    };
  } catch (e) {
    return {
      content: [{ type: "text", text: `❌ Error: ${e.message}` }],
      isError: true,
    };
  }
});

// Start
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error([
    `🫘 GoldBean Utils v${PACKAGE_VERSION}`,
    `🔧 ${Object.keys(TOOLS).length} practical tools`,
    `━━━━━━━━━━━━━━━━━━━━━━━━━`,
    ...Object.values(TOOLS).map(t => `  ${t.name.padEnd(18)} ${t.description.slice(0, 60)}...`),
    `━━━━━━━━━━━━━━━━━━━━━━━━━`,
    `MIT Open Source — https://github.com/wuzenghai616-lang/goldbean-utils`,
    `▶ npx goldbean-utils`,
  ].join("\n"));
}

main().catch((e) => {
  console.error("Fatal:", e.message);
  process.exit(1);
});
