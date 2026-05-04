const fs = require('fs');
const readline = require('readline');
const { sequelize } = require('../src/config/database');
const Company = require('../src/models/Company');

async function importRENAv5() {
  console.log('🚀 Import RENA v5 - mise à jour forcée...\n');
  
  await sequelize.authenticate();
  console.log('✅ Connecté à PostgreSQL\n');

  const filePath = "C:\\Users\\elvis\\Downloads\\Liste_rena.csv";
  const fileStream = fs.createReadStream(filePath, { encoding: 'utf-8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });
  
  let isFirstLine = true;
  let updated = 0;
  
  for await (const line of rl) {
    if (isFirstLine) {
      isFirstLine = false;
      continue;
    }
    
    if (!line.trim()) continue;
    
    const parts = line.split(';');
    
    const neq = parts[0]?.trim();
    const infraction = parts[9]?.trim();
    const decision = parts[10]?.trim();
    const info = parts[11]?.trim();
    const category = parts[12]?.trim();
    const endDate = parts[8]?.trim();
    
    if (!neq || neq === 'NEQ') continue;
    
    // Construire la raison
    let reason = '';
    if (infraction && infraction !== '') reason = infraction;
    if (decision && decision !== '') reason = reason ? `${reason} | ${decision}` : decision;
    if (info && info !== '') reason = reason ? `${reason} | ${info}` : info;
    
    // Mettre à jour DIRECTEMENT avec SQL
    const updateQuery = `
      UPDATE "Companies" 
      SET "legalStatus" = 'Non admissible',
          "legalStatusReason" = $1,
          "legalStatusCategory" = $2,
          "legalStatusDate" = $3,
          "dataCompletenessScore" = GREATEST(COALESCE("dataCompletenessScore", 0), 60)
      WHERE "businessNumber" = $4
    `;
    
    const result = await sequelize.query(updateQuery, {
      replacements: [reason.substring(0, 1000) || null, category || null, endDate || null, neq],
      type: sequelize.QueryTypes.UPDATE
    });
    
    if (result[1] > 0) {
      updated++;
      if (updated % 100 === 0) console.log(`📊 ${updated} entreprises mises à jour`);
    }
  }
  
  console.log(`\n✅ ${updated} entreprises mises à jour avec les infractions`);
  
  // Vérification
  const check = await sequelize.query(`
    SELECT COUNT(*) FROM "Companies" 
    WHERE "legalStatus" = 'Non admissible' 
    AND "legalStatusReason" IS NOT NULL 
    AND "legalStatusReason" != ''
  `, { type: sequelize.QueryTypes.SELECT });
  
  console.log(`📋 Entreprises avec raison renseignée: ${check[0].count}`);
  
  await sequelize.close();
}

importRENAv5();