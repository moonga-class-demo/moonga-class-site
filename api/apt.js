// api/apt.js
// 서버에서만 실행됩니다. 인증키는 환경 변수 DATA_GO_KR_KEY에서 읽고, 브라우저로는 내보내지 않습니다.
// 호출 예: GET /api/apt            → 지난달 강남구 거래
//          GET /api/apt?ym=202611  → 원하는 달(YYYYMM) 거래

const ENDPOINT =
  'https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev';
const LAWD_CD = '11680'; // 서울 강남구
const PAGE_SIZE = 1000;
const MAX_PAGES = 10;

// 한국 시간 기준 "지난달"을 YYYYMM으로 돌려줍니다.
function lastMonthKST() {
  const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  let year = kst.getUTCFullYear();
  let month = kst.getUTCMonth(); // 이번 달(0부터) = 지난달(1부터)
  if (month === 0) {
    year -= 1;
    month = 12;
  }
  return `${year}${String(month).padStart(2, '0')}`;
}

function tag(block, name) {
  const m = block.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? m[1].trim() : '';
}

// 인증키는 "Encoding"(이미 % 로 바뀐 키)과 "Decoding" 두 종류가 있어서, 어느 쪽을 넣어도 되게 맞춥니다.
function normalizeKey(raw) {
  try {
    return encodeURIComponent(decodeURIComponent(raw));
  } catch {
    return encodeURIComponent(raw);
  }
}

function parsePage(xml) {
  const code = tag(xml, 'resultCode');
  if (!code) {
    // 인증 오류 등은 다른 모양으로 옵니다.
    const msg = tag(xml, 'returnAuthMsg') || tag(xml, 'errMsg') || '알 수 없는 응답';
    throw new Error(`공공데이터포털 응답 오류: ${msg}`);
  }
  if (code !== '00' && code !== '000') {
    throw new Error(`공공데이터포털 오류 ${code}: ${tag(xml, 'resultMsg')}`);
  }

  const total = Number(tag(xml, 'totalCount')) || 0;
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)]
    .map((m) => m[1])
    .map((b) => ({
      apt: tag(b, 'aptNm'),
      dong: tag(b, 'umdNm'),
      area: parseFloat(tag(b, 'excluUseAr')) || 0, // 전용면적(㎡)
      floor: Number(tag(b, 'floor')) || 0,
      amount: parseInt(tag(b, 'dealAmount').replace(/,/g, ''), 10) || 0, // 만원
      day: Number(tag(b, 'dealDay')) || 0,
      canceled: tag(b, 'cdealType') === 'O', // 거래가 취소된 건
    }));

  return { total, items };
}

module.exports = async function handler(req, res) {
  const key = process.env.DATA_GO_KR_KEY;
  if (!key) {
    return res
      .status(500)
      .json({ error: '서버에 환경 변수 DATA_GO_KR_KEY가 설정되어 있지 않습니다.' });
  }

  const ym = /^\d{6}$/.test(String(req.query?.ym || '')) ? String(req.query.ym) : lastMonthKST();

  try {
    const all = [];
    let total = Infinity;

    for (let page = 1; page <= MAX_PAGES && all.length < total; page += 1) {
      const url =
        `${ENDPOINT}?serviceKey=${normalizeKey(key)}` +
        `&LAWD_CD=${LAWD_CD}&DEAL_YMD=${ym}` +
        `&pageNo=${page}&numOfRows=${PAGE_SIZE}`;

      const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error(`공공데이터포털 HTTP ${r.status}`);

      const { total: t, items } = parsePage(await r.text());
      total = t;
      if (items.length === 0) break;
      all.push(...items);
    }

    const items = all.filter((i) => !i.canceled && i.amount > 0);

    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).json({ ym, count: items.length, items });
  } catch (err) {
    return res.status(502).json({ error: err.message || '실거래 자료를 가져오지 못했습니다.' });
  }
};
