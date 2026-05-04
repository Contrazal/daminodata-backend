const fs = require('fs');
const readline = require('readline');
const { sequelize } = require('../src/config/database');
const Company = require('../src/models/Company');

async function importNEQStream() {
  console.log('🚀 Import du fichier NEQ Québec (mode streaming)...\n');
  
  await sequelize.authenticate();
  console.log('✅ Connecté à PostgreSQL\n');

  const filePath = process.argv[2];
  if (!filePath) {
    console.error('Usage: node import-neq-stream.js <chemin_fichier.csv>');
    process.exit(1);
  }
  
  console.log(`📖 Lecture du fichier: ${filePath}\n`);
  
  const fileStream = fs.createReadStream(filePath, { encoding: 'utf-8' });
  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity
  });
  
  let isFirstLine = true;
  let headers = [];
  let imported = 0;
  let skipped = 0;
  let lineCount = 0;
  let batch = [];
  const BATCH_SIZE = 100;
  
  for await (const line of rl) {
    lineCount++;
    
    if (isFirstLine) {
      headers = line.split(',');
      console.log(`📋 En-têtes trouvés: ${headers.length} colonnes\n`);
      isFirstLine = false;
      continue;
    }
    
    if (!line.trim()) continue;
    
    // Parser CSV simple pour cette ligne
    const values = [];
    let inQuotes = false;
    let current = '';
    
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === ',' && !inQuotes) {
        values.push(current);
        current = '';
      } else {
        current += char;
      }
    }
    values.push(current);
    
    const clean = values.map(v => v.replace(/^"|"$/g, '').trim());
    
    // Index des colonnes
    const legalName = clean[32];  // NOM_LOCLT_CONSTI
    const neq = clean[0];          // NEQ
    
    // Ignorer les lignes vides ou invalides
    if (!legalName || legalName === '' || legalName === 'NON DÉCLARÉ') {
      skipped++;
      continue;
    }
    
    // Construire l'adresse
    let address = clean[36];  // ADR_DOMCL_LIGN1_ADR
    if (clean[37]) address += ', ' + clean[37];
    if (clean[38]) address += ', ' + clean[38];
    if (clean[39]) address += ', ' + clean[39];
    
    // Extraire ville et code postal
    let city = null;
    let postalCode = null;
    const addressPart = clean[37] || clean[36] || '';
    const cityMatch = addressPart.match(/[A-ZÀ-ÖØ-öø-ÿ\s\-]+/);
    if (cityMatch) city = cityMatch[0].trim();
    const postalMatch = addressPart.match(/[A-Z][0-9][A-Z] ?[0-9][A-Z][0-9]/i);
    if (postalMatch) postalCode = postalMatch[0].toUpperCase();
    
    const company = {
      legalName: legalName,
      businessNumber: neq,
      legalStatus: clean[6] === 'RO' ? 'Active' : 'Inactive',
      incorporationDate: clean[2] || null,
      address: address.substring(0, 500) || null,
      city: city,
      province: 'QC',
      postalCode: postalCode,
      industryCode: clean[17] || null,
      industryName: clean[19] || null,
    };
    
    batch.push(company);
    
    if (batch.length >= BATCH_SIZE) {
      const result = await saveBatch(batch);
      imported += result.imported;
      skipped += result.skipped;
      console.log(`📊 Processed: ${lineCount} | Imported: ${imported} | Skipped: ${skipped}`);
      batch = [];
    }
  }
  
  // Dernier lot
  if (batch.length > 0) {
    const result = await saveBatch(batch);
    imported += result.imported;
    skipped += result.skipped;
  }
  
  console.log('\n' + '='.repeat(50));
  console.log('📊 RÉSUMÉ IMPORT NEQ');
  console.log('='.repeat(50));
  console.log(`✅ Lignes traitées: ${lineCount - 1}`);
  console.log(`✅ Entreprises importées: ${imported}`);
  console.log(`⏭️ Ignorées: ${skipped}`);
  
  const total = await Company.count();
  console.log(`📊 Total entreprises dans la base: ${total}`);
  
  await sequelize.close();
}

async function saveBatch(companies) {
  let imported = 0;
  let skipped = 0;
  
  for (const company of companies) {
    try {
      // Vérifier si NEQ existe déjà
      const existing = await Company.findOne({
        where: { businessNumber: company.businessNumber }
      });
      
      if (!existing) {
        const newCompany = await Company.create(company);
        newCompany.dataCompletenessScore = newCompany.calculateCompletenessScore();
        await newCompany.save();
        imported++;
      } else {
        skipped++;
      }
    } catch (err) {
      skipped++;
    }
  }
  
  return { imported, skipped };
}

// Exécution
importNEQStream();