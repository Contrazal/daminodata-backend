const fs = require('fs');
const readline = require('readline');
const { sequelize, Op } = require('../src/config/database');
const Company = require('../src/models/Company');

async function importRENAv4() {
  console.log('🚀 Import RENA v4 - avec debug...\n');
  
  await sequelize.authenticate();
  console.log('✅ Connecté à PostgreSQL\n');

  const filePath = "C:\\Users\\elvis\\Downloads\\Liste_rena.csv";
  const fileStream = fs.createReadStream(filePath, { encoding: 'utf-8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });
  
  let isFirstLine = true;
  let imported = 0;
  let updated = 0;
  let errors = 0;
  let lineCount = 0;
  let exampleReason = null;
  
  for await (const line of rl) {
    lineCount++;
    if (isFirstLine) {
      isFirstLine = false;
      console.log('📋 Lecture du fichier RENA...');
      continue;
    }
    
    if (!line.trim()) continue;
    
    const parts = line.split(';');
    
    const neq = parts[0]?.trim();
    let companyName = parts[1]?.trim();
    const address = parts[2]?.trim();
    const endDate = parts[8]?.trim();
    const infraction = parts[9]?.trim();
    const decision = parts[10]?.trim();
    const info = parts[11]?.trim();
    const category = parts[12]?.trim();
    
    if (!neq || !companyName) {
      errors++;
      continue;
    }
    
    // DEBUG: Affiche les 5 premières infractions
    if (lineCount <= 6 && infraction) {
      console.log(`\n📝 Ligne ${lineCount}:`);
      console.log(`  NEQ: ${neq}`);
      console.log(`  Infraction: ${infraction.substring(0, 100)}...`);
      console.log(`  Décision: ${decision?.substring(0, 50)}...`);
    }
    
    let reason = '';
    if (infraction && infraction !== '') {
      reason = infraction;
    }
    if (decision && decision !== '') {
      reason = reason ? `${reason} | ${decision}` : decision;
    }
    if (info && info !== '') {
      reason = reason ? `${reason} | ${info}` : info;
    }
    
    // Sauvegarde un exemple
    if (!exampleReason && reason) {
      exampleReason = reason;
    }
    
    let cleanName = companyName;
    if (cleanName.length > 100) {
      cleanName = `Entreprise ${neq}`;
    }
    cleanName = cleanName.replace(/[^\w\s\-\'\.&éèêëàâôîïçûüÿ]/g, '').substring(0, 255);
    
    let existing = await Company.findOne({ where: { businessNumber: neq } });
    
    if (existing) {
      existing.legalStatus = 'Non admissible';
      if (reason) existing.legalStatusReason = reason.substring(0, 1000);
      if (endDate && endDate !== '') existing.legalStatusDate = endDate;
      if (category && category !== '') existing.legalStatusCategory = category;
      await existing.save();
      updated++;
    } else {
      try {
        const company = {
          legalName: cleanName,
          businessNumber: neq,
          address: address ? address.substring(0, 500) : null,
          legalStatus: 'Non admissible',
          legalStatusReason: reason ? reason.substring(0, 1000) : null,
          legalStatusDate: endDate || null,
          legalStatusCategory: category || null,
          province: 'QC',
          dataCompletenessScore: 60,
        };
        await Company.create(company);
        imported++;
      } catch (err) {
        errors++;
      }
    }
    
    if ((imported + updated) % 200 === 0) {
      console.log(`📊 Progress: ${imported} nouveaux, ${updated} mis à jour`);
    }
  }
  
  console.log('\n' + '='.repeat(50));
  console.log('📊 RÉSUMÉ IMPORT RENA v4');
  console.log('='.repeat(50));
  console.log(`✅ Nouvelles entreprises: ${imported}`);
  console.log(`🔄 Entreprises mises à jour: ${updated}`);
  console.log(`❌ Erreurs: ${errors}`);
  console.log(`📊 Lignes traitées: ${lineCount - 1}`);
  
  if (exampleReason) {
    console.log(`\n📋 Exemple d'infraction trouvée dans le CSV: ${exampleReason.substring(0, 150)}...`);
  } else {
    console.log(`\n⚠️ Aucune infraction trouvée dans le CSV !`);
  }
  
  const renaCount = await Company.count({ where: { legalStatus: 'Non admissible' } });
  const reasonCount = await Company.count({ where: { legalStatus: 'Non admissible', legalStatusReason: { [Op.ne]: null } } });
  console.log(`⚠️ Entreprises non admissibles: ${renaCount}`);
  console.log(`📋 Avec raison renseignée: ${reasonCount}`);
  
  await sequelize.close();
}

importRENAv4();