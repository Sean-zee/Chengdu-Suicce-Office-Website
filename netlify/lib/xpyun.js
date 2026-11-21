/* ============================================================
   芯烨云 XPYun 公共工具（print-order.js / print-reservation.js 共用）
   放在 functions 目录之外，所以不会被当成独立的网络接口发布。
   ============================================================ */

const crypto = require("crypto");

const PRINT_URL = "https://open.xpyun.net/api/openapi/xprinter/print";

// 小票 58mm：正常字号一行 32 个英文字母；放大一倍（<B>）后一行 16 个
const BIG_WIDTH = 15; // 留 1 格余量，避免刚好写满一行时多换出一个空行

function sign(user, key, timestamp) {
  return crypto.createHash("sha1").update(user + key + timestamp).digest("hex");
}

/* 清洗要打印的文字：
   - 打印机按 GBK 编码，表情符号（🙏🌸 等）、特殊引号等转不过去，
     整句备注会打不出来 —— 所以只保留 英文/数字/常用符号 和 汉字
   - 法语重音字母转成不带重音的字母（é → e）
   - 换行改成 " / "，避免备注里的回车破坏小票排版 */
const DIACRITICS_RE = new RegExp("[\\u0300-\\u036f]", "g");
const NOT_PRINTABLE_RE = new RegExp("[^\\x20-\\x7E\\u4E00-\\u9FA5]", "g");

function cleanText(str, max = 300) {
  return String(str == null ? "" : str)
    .normalize("NFKC")
    .replace(/[‘’‛′]/g, "'")
    .replace(/[“”„″]/g, '"')
    .replace(/[–—−]/g, "-")
    .replace(/…/g, "...")
    .replace(/œ/g, "oe").replace(/Œ/g, "OE")
    .replace(/æ/g, "ae").replace(/Æ/g, "AE")
    .normalize("NFD")
    .replace(DIACRITICS_RE, "")
    .replace(/[\r\n]+/g, " / ")
    .replace(/&/g, "+")
    .replace(/[<>]/g, " ")
    .replace(NOT_PRINTABLE_RE, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

// 左右两端对齐："2x N31" ...... "40.00"（空格补齐到 width 个字符）
function padLine(left, right, width = BIG_WIDTH) {
  const gap = width - left.length - right.length;
  return gap >= 1 ? left + " ".repeat(gap) + right : left + " " + right;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* 发送一张小票。
   - voice: 2 来单响铃；mode: 1 打印机离线时先排队，恢复联网后自动补打
   - 芯烨云偶尔返回 1004（官方文档写明"重新调用一次即可"），所以最多自动重试 2 次
   - idempotent 同一号码 5 分钟内只打一次，防止重复出票（重复提交按"已打印"处理） */
async function sendPrint({ content, idempotent, expiresIn }) {
  const user = process.env.XPYUN_USER;
  const key = process.env.XPYUN_USER_KEY;
  const sn = process.env.XPYUN_PRINTER_SN;
  if (!user || !key || !sn) {
    console.error("XPYun env vars missing");
    return { status: 500, body: { error: "printer not configured" } };
  }

  let last = {};
  let suffix = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const payload = {
      user, timestamp, sign: sign(user, key, timestamp), sn,
      content, copies: 1, voice: 2, mode: 1,
      idempotent: idempotent + suffix
    };
    if (expiresIn) payload.expiresIn = expiresIn;

    try {
      const res = await fetch(PRINT_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json;charset=UTF-8" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(6000)
      });
      const data = await res.json();
      if (data.code === 0) return { status: 200, body: { ok: true, data: data.data, attempts: attempt + 1 } };
      if (data.code === 1013) return { status: 200, body: { ok: true, duplicate: true } };
      last = data;
      console.error("XPYun print failed", attempt + 1, data);
      if (data.code !== 1004) break;
      suffix = "-r" + (attempt + 1); // 1004 = 订单没生成，换个号再试
    } catch (err) {
      last = { msg: String(err && err.message) };
      console.error("XPYun request error", attempt + 1, last.msg);
    }
    await sleep(400);
  }
  return { status: 502, body: { error: last.msg || "print failed", raw: last } };
}

module.exports = { cleanText, padLine, sendPrint, BIG_WIDTH };
