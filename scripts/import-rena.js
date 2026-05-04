const fs = require('fs');
const readline = require('readline');
const { sequelize } = require('../src/config/database');
const Company = require('../src/models/Company');

async function importRENA() {
  console.log('🚀 Import du Registre des entreprises non admissibles (RENA)...\n');
  
  await sequelize.authenticate();
  console.log('✅ Connecté à PostgreSQL\n');

  const filePath = "C:\\Users\\elvis\\Downloads\\Liste_rena.csv";
  const fileStream = fs.createReadStream(filePath, { encoding: 'utf-8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });
  
  let isFirstLine = true;
  let imported = 0;
  let updated = 0;
  let skipped = 0;
  let lineCount = 0;
  
  for await (const line of rl) {
    lineCount++;
    if (isFirstLine) {
      isFirstLine = false;
      console.log('📋 Lecture du fichier...');
      continue;
    }
    
    if (!line.trim()) continue;
    
    // Parser CSV (format tabulation ou virgule)
    let parts;
    if (line.includes('\t')) {
      parts = line.split('\t');
    } else {
      parts = line.split(',');
    }
    
    const clean = parts.map(p => p.replace(/^"|"$/g, '').trim());
    
    const neq = clean[0];
    const legalName = clean[1];
    const address = clean[2];
    const infraction = clean[8];
    const decision = clean[9];
    const category = clean[11];
    const endDate = clean[7];
    
    if (!neq || !legalName) {
      skipped++;
      continue;
    }
    
    // Vérifier si l'entreprise existe déjà
    const existing = await Company.findOne({ where: { businessNumber: neq } });
    
    if (existing) {
      // Mettre à jour avec les infos RENA
      existing.legalStatus = 'Non admissible';
      existing.legalStatusReason = infraction;
      existing.legalStatusDate = endDate;
      existing.legalStatusCategory = category;
      existing.dataCompletenessScore = Math.max(existing.dataCompletenessScore, 50);
      await existing.save();
      updated++;
      if (updated % 10 === 0) console.log(`📊 Mis à jour: ${updated}`);
    } else {
      // Créer une nouvelle entreprise
      const company = {
        legalName: legalName.substring(0, 255),
        businessNumber: neq,
        address: address ? address.substring(0, 500) : null,
        legalStatus: 'Non admissible',
        legalStatusReason: infraction,
        legalStatusDate: endDate,
        legalStatusCategory: category,
        dataCompletenessScore: 50,
      };
      
      // Extraire ville de l'adresse
      if (address) {
        const cityMatch = address.match(/([A-ZÀ-ÖØ-öø-ÿ\s\-]+?),/i);
        if (cityMatch) company.city = cityMatch[1].trim();
        const postalMatch = address.match(/[A-Z][0-9][A-Z][0-9][A-Z][0-9]/i);
        if (postalMatch) company.postalCode = postalMatch[0];
        const province = 'QC';
        company.province = province;
      }
      
      try {
        await Company.create(company);
        imported++;
        if (imported % 10 === 0) console.log(`📊 Importés: ${imported}`);
      } catch (err) {
        skipped++;
      }
    }
  }
  
  console.log('\n' + '='.repeat(50));
  console.log('📊 RÉSUMÉ IMPORT RENA');
  console.log('='.repeat(50));
  console.log(`✅ Nouvelles entreprises importées: ${imported}`);
  console.log(`🔄 Entreprises mises à jour: ${updated}`);
  console.log(`⏭️ Ignorées: ${skipped}`);
  console.log(`📊 Lignes traitées: ${lineCount - 1}`);
  
  const total = await Company.count();
  console.log(`📊 Total entreprises dans la base: ${total}`);
  
  await sequelize.close();
}

importRENA();