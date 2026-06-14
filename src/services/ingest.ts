/**
 * ============================================
 * データ投入サービス (Ingest Service)
 * ============================================
 *
 * 使い方:
 *   npm run ingest
 */

import { pool } from "../mastra/index.js";

const SAMPLE_REVIEWS = [
  { shopId: "store-001", shopName: "ラーメン太郎", text: "ラーメンがとても美味しかったです。スープが濃厚で、チャーシューも柔らかい。スタッフの対応も丁寧でした。また来ます！", category: "restaurant" },
  { shopId: "store-001", shopName: "ラーメン太郎", text: "雰囲気は良かったですが、待ち時間が長すぎました。料理の味は普通です。", category: "restaurant" },
  { shopId: "store-001", shopName: "ラーメン太郎", text: "最高！豚骨スープが口に広がる。チャーシューはとろけるように柔らかく、麺の硬さも完璧。", category: "restaurant" },
  { shopId: "store-002", shopName: "カフェ・ブルー", text: "コーヒーが香り高く、ケーキも美味しい。静かな空間で仕事がはかどりました。Wi-Fiも快適。", category: "cafe" },
  { shopId: "store-002", shopName: "カフェ・ブルー", text: "ちょっと待ちましたが、出てきたスープは絶品。特にチキンの柔らかさが印象的。", category: "cafe" },
  { shopId: "store-003", shopName: "居酒屋 魚太郎", text: "新鮮な刺身が最高！特にマグロは絶品。日本酒の種類も豊富で、スタッフのおかげで素敵な夜を過ごせた。", category: "restaurant" },
  { shopId: "store-003", shopName: "居酒屋 魚太郎", text: "料理は美味しいけど値段がちょっと高いかな。雰囲気は良いので、たまの贅沢に良いかも。", category: "restaurant" },
  { shopId: "store-004", shopName: "ホテル・グランデ", text: "眺望が最高。部屋も清潔で、スタッフの対応も丁寧でした。朝食の和食メニューが特に美味しかった。", category: "hotel" },
  { shopId: "store-004", shopName: "ホテル・グランデ", text: "部屋のエアコンが少しうるさくて、眠れなかった。それ以外は満足。", category: "hotel" },
  { shopId: "store-005", shopName: "バー・ムーンライト", text: "カクテルの種類が豊富で、バーテンダーが作るモヒートが絶品。雰囲気も良くデートに最適。", category: "bar" },
];

async function main() {
  console.log(`[ingest] ${SAMPLE_REVIEWS.length} 件の口コミデータを投入します...`);

  let success = 0;
  let fail = 0;

  for (const review of SAMPLE_REVIEWS) {
    try {
      await pool.query(
        `INSERT INTO kuchikomi_reviews (shop_id, shop_name, review_text, category)
         VALUES ($1, $2, $3, $4)`,
        [review.shopId, review.shopName, review.text, review.category]
      );

      success++;
      console.log(`[ingest] ✅ ${review.shopName}: "${review.text.substring(0, 30)}..."`);
    } catch (err) {
      fail++;
      console.error(`[ingest] ❌ ${review.shopName}:`, err);
    }
  }

  const result = await pool.query("SELECT COUNT(*) FROM kuchikomi_reviews");
  console.log(`\n[ingest] 投入完了: ${success} 件成功, ${fail} 件失敗`);
  console.log(`[ingest] DB 合計: ${result.rows[0].count} 件`);

  await pool.end();
}

main().catch(console.error);
