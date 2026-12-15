// api/apt.js
// 강남구(11680) 지난달 아파트 매매 실거래를 공공데이터포털에서 받아 JSON으로 돌려줍니다.
// 인증키는 환경 변수 DATA_GO_KR_KEY 에서 읽습니다. (Node 18 이상, Vercel 방식 함수)

const ENDPOINT =
  "https://apis.data.go.kr/1613000/RTMSDataSvcAptTrade/getRTMSDataSvcAptTrade";
const LAWD_CD = "11680"; // 서울 강남구
const ROWS = 1000;

// 한국 시간 기준 지난달을 YYYYMM 으로 계산
function lastMonthKST() {
  const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  let y = kst.getUTCFullYear();
  let m = kst.getUTCMonth(); // 0~11, 이번 달 -1 = 지난달 번호
  if (m === 0) {
    y -= 1;
    m = 12;
  }
  return `${y}${String(m).padStart(2, "0")}`;
}

// <tag>값</tag> 에서 값 꺼내기
function pick(block, tag) {
  const m = block.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  return m ? m[1].trim() : "";
}

function parseXml(xml) {
  const code = pick(xml, "resultCode");
  if (code && code !== "00" && code !== "000") {
    throw new Error(`공공데이터포털 오류 ${code}: ${pick(xml, "resultMsg")}`);
  }
  const totalCount = Number(pick(xml, "totalCount")) || 0;
  const items = [];
  const re = /<item>([\s\S]*?)<\/item>/g;
  let m;
  while ((m = re.exec(xml))) {
    const b = m[1];
    const amount = Number(pick(b, "dealAmount").replace(/,/g, ""));
    if (!amount) continue;
    // 해제(취소)된 거래는 제외
    if (pick(b, "cdealType")) continue;
    items.push({
      name: pick(b, "aptNm"),
      dong: pick(b, "umdNm"),
      area: Number(pick(b, "excluUseAr")),
      floor: Number(pick(b, "floor")),
      amount, // 단위: 만원
      date: `${pick(b, "dealYear")}-${pick(b, "dealMonth").padStart(2, "0")}-${pick(
        b,
        "dealDay"
      ).padStart(2, "0")}`,
    });
  }
  return { totalCount, items };
}

module.exports = async function handler(req, res) {
  const key = process.env.DATA_GO_KR_KEY;
  if (!key) {
    res.status(500).json({ error: "환경 변수 DATA_GO_KR_KEY 가 없습니다." });
    return;
  }

  // ?ym=202611 처럼 달을 바꿔 볼 수도 있고, 없으면 지난달
  const ym = /^\d{6}$/.test(req.query?.ym || "") ? req.query.ym : lastMonthKST();
  // 이미 인코딩된 키(% 포함)는 그대로, 아니면 인코딩
  const serviceKey = key.includes("%") ? key : encodeURIComponent(key);

  try {
    const all = [];
    let page = 1;
    let total = 0;
    do {
      const url =
        `${ENDPOINT}?serviceKey=${serviceKey}` +
        `&LAWD_CD=${LAWD_CD}&DEAL_YMD=${ym}` +
        `&pageNo=${page}&numOfRows=${ROWS}`;
      const r = await fetch(url);
      if (!r.ok) throw new Error(`요청 실패 (${r.status})`);
      const { totalCount, items } = parseXml(await r.text());
      total = totalCount;
      all.push(...items);
      page += 1;
      if (items.length === 0) break;
    } while (all.length < total && page <= 20);

    all.sort((a, b) => (a.date < b.date ? 1 : -1));
    res.setHeader("Cache-Control", "s-maxage=3600, stale-while-revalidate=86400");
    res.status(200).json({ ym, count: all.length, items: all });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
};
