const fs = require('fs');
const { sequelize } = require('../src/config/database');

async function updateRena() {
  console.log('🚀 Mise à jour des entreprises RENA...\n');
  
  await sequelize.authenticate();
  console.log('✅ Connecté à PostgreSQL\n');

  const content = fs.readFileSync('C:\\Users\\elvis\\Downloads\\Liste_rena.csv', 'utf-8');
  const lines = content.split('\n');
  let updated = 0;
  let errors = 0;

  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    
    const parts = lines[i].split(';');
    if (parts.length < 13) continue;
    
    const neq = parts[0].trim();
    if (neq === 'NEQ' || neq === '') continue;
    
    const infraction = (parts[9] || '').trim();
    const decision = (parts[10] || '').trim();
    const info = (parts[11] || '').trim();
    const category = (parts[12] || '').trim();
    const endDateStr = (parts[8] || '').trim();
    
    let reason = infraction;
    if (decision && decision !== '') {
      reason = reason ? reason + ' | ' + decision : decision;
    }
    if (info && info !== '') {
      reason = reason ? reason + ' | ' + info : info;
    }
    
    if (!reason || reason === '') continue;
    
    let endDate = null;
    if (endDateStr && endDateStr !== '') {
      const dateParts = endDateStr.split('/');
      if (dateParts.length === 3) {
        endDate = `${dateParts[2]}-${dateParts[1]}-${dateParts[0]}`;
      }
    }
    
    try {
      // Utilisation de la méthode update de Sequelize au lieu de query brute
      const [affectedCount] = await sequelize.query(
        `UPDATE "Companies" 
         SET "legalStatusReason" = :reason, 
             "legalStatusCategory" = :category, 
             "legalStatusDate" = :endDate, 
             "legalStatus" = :status,
             "dataCompletenessScore" = GREATEST(COALESCE("dataCompletenessScore", 0), 60)
         WHERE "businessNumber" = :neq`,
        {
          replacements: {
            reason: reason.substring(0, 1000),
            category: category || null,
            endDate: endDate,
            status: 'Non admissible',
            neq: neq
          },
          type: sequelize.QueryTypes.UPDATE
        }
      );
      
      if (affectedCount > 0) {
        updated++;
        if (updated % 100 === 0) console.log(`📊 ${updated} entreprises mises à jour`);
      }
    } catch (err) {
      errors++;
      if (errors < 5) console.log(`❌ Erreur pour ${neq}:`, err.message);
    }
  }
  
  console.log('\n' + '='.repeat(50));
  console.log('📊 RÉSULTAT FINAL');
  console.log('='.repeat(50));
  console.log(`✅ Mises à jour: ${updated}`);
  console.log(`❌ Erreurs: ${errors}`);
  
  const check = await sequelize.query(
    `SELECT COUNT(*) FROM "Companies" 
     WHERE "legalStatus" = 'Non admissible' 
     AND "legalStatusReason" IS NOT NULL 
     AND "legalStatusReason" != ''`,
    { type: sequelize.QueryTypes.SELECT }
  );
  console.log(`\n📋 Entreprises avec raison renseignée: ${check[0].count}`);
  
  await sequelize.close();
}

updateRena();