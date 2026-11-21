/* ============================================================
   Restaurant Chengdu — 预约订位小票打印（芯烨云 XPYun）
   收到新的订位申请后，推给厨房/前台打印机（会响铃提醒）。
   跟 print-order.js 是同一套芯烨云账号和环境变量
   （XPYUN_USER / XPYUN_USER_KEY / XPYUN_PRINTER_SN），只是小票内容不同。
   ============================================================ */

const { cleanText, padLine, sendPrint } = require("../lib/xpyun");

function buildTicket(r) {
  const lines = [];
  const typeLabel = r.mode === "fondue" ? "FONDUE CHINOISE" : "TABLE";

  lines.push(`<C><B>CHENGDU<BR></B></C>`);
  lines.push(`<C><HB>RESERVATION ${cleanText(r.number, 24)}<BR></HB></C>`);
  lines.push(`--------------------------------<BR>`);
  lines.push(`<C><B>${typeLabel}<BR></B></C>`);
  lines.push(`<L><B>${padLine(cleanText(r.time, 8), cleanText(r.people, 4) + " pers")}<BR></B></L>`);
  lines.push(`<L><HB>${cleanText(r.dayLabel, 40)}<BR></HB></L>`);
  lines.push(`--------------------------------<BR>`);
  lines.push(`<L><HB>${cleanText(r.name, 40)}<BR>${cleanText(r.phone, 24)}<BR></HB></L>`);

  const email = cleanText(r.email, 60);
  if (email) lines.push(`<L>${email}<BR></L>`);

  const notes = cleanText(r.notes, 400);
  if (notes) {
    lines.push(`--------------------------------<BR>`);
    lines.push(`<L><B>NOTE: ${notes}<BR></B></L>`);
  }

  lines.push(`--------------------------------<BR>`);
  lines.push(`<C>A confirmer par telephone<BR></C>`);

  return lines.join("\n");
}

exports.handler = async function (event) {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  let r;
  try {
    r = JSON.parse(event.body || "{}");
    if (!r.number || !r.dayLabel || !r.time) {
      throw new Error("invalid reservation payload");
    }
  } catch (err) {
    return { statusCode: 400, body: JSON.stringify({ error: "invalid reservation payload" }) };
  }

  const result = await sendPrint({ content: buildTicket(r), idempotent: r.number });
  return { statusCode: result.status, body: JSON.stringify(result.body) };
};

exports.buildTicket = buildTicket;
