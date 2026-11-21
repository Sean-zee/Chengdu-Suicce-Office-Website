/* ============================================================
   Restaurant Chengdu — 厨房小票打印（芯烨云 XPYun）
   收到新订单后，自动把小票推给厨房打印机（会响铃提醒）。
   这个文件只在 Netlify 服务器端运行，不会被浏览器看到，
   所以密钥可以安全地写在 Netlify 后台的环境变量里。

   需要在 Netlify 网站后台 → Site settings → Environment variables 配置：
     XPYUN_USER       芯烨云开发者账号（登录邮箱）
     XPYUN_USER_KEY   芯烨云开发者密钥
     XPYUN_PRINTER_SN 打印机编号（机身背面贴纸）

   小票排版：58mm 小纸，字大优先、省纸 —— 菜品只印"数量 + 编号 + 价格"，不印菜名。
   ============================================================ */

const { cleanText, padLine, sendPrint } = require("../lib/xpyun");

function buildTicket(order) {
  const lines = [];

  lines.push(`<C><B>CHENGDU<BR></B></C>`);
  lines.push(`<C><HB>${cleanText(order.number, 24)}<BR></HB></C>`);
  lines.push(`<C><B>RETRAIT ${cleanText(order.pickupTime, 8)}<BR></B></C>`);
  lines.push(`<C><HB>${cleanText(order.pickupDay, 40)}<BR></HB></C>`);
  lines.push(`--------------------------------<BR>`);

  order.items.forEach((i) => {
    const left = `${Number(i.qty)}x N${cleanText(i.no, 6)}`;
    const right = (Number(i.price) * Number(i.qty)).toFixed(2);
    lines.push(`<L><B>${padLine(left, right)}<BR></B></L>`);
  });

  lines.push(`--------------------------------<BR>`);
  lines.push(`<L><B>${padLine("TOTAL", Number(order.totalDue).toFixed(2))}<BR></B></L>`);

  const notes = cleanText(order.notes, 400);
  if (notes) {
    lines.push(`--------------------------------<BR>`);
    lines.push(`<L><B>NOTE: ${notes}<BR></B></L>`);
  }

  lines.push(`--------------------------------<BR>`);
  lines.push(`<L><HB>${cleanText(order.name, 40)}<BR>${cleanText(order.phone, 24)}<BR></HB></L>`);
  lines.push(`<C>Paiement sur place<BR></C>`);

  return lines.join("\n");
}

exports.handler = async function (event) {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  let order;
  try {
    order = JSON.parse(event.body || "{}");
    if (!order.number || !Array.isArray(order.items) || !order.items.length) {
      throw new Error("invalid order payload");
    }
  } catch (err) {
    return { statusCode: 400, body: JSON.stringify({ error: "invalid order payload" }) };
  }

  const result = await sendPrint({ content: buildTicket(order), idempotent: order.number });
  return { statusCode: result.status, body: JSON.stringify(result.body) };
};

exports.buildTicket = buildTicket;
