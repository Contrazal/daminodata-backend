const fs = require('fs');
const readline = require('readline');
const { sequelize } = require('../src/config/database');
const Company = require('../src/models/Company');

async function importHealthFacilities() {
  console.log('🚀 Import des établissements de santé...\n');
  
  await sequelize.authenticate();
  console.log('✅ Connecté à PostgreSQL\n');

  const filePath = "C:\\Users\\elvis\\Downloads\\bdoess_v1.1.csv"; // ← À adapter
  const fileStream = fs.createReadStream(filePath, { encoding: 'utf-8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });
  
  let isFirstLine = true;
  let imported = 0;
  let skipped = 0;
  let batch = [];
  const BATCH_SIZE = 100;
  
  for await (const line of rl) {
    if (isFirstLine) {
      isFirstLine = false;
      continue;
    }
    
    if (!line.trim()) continue;
    
    // Parser CSV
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
    const name = clean[1];           // nom_établissement
    const type = clean[3];           // type_établissement_bdoess
    const address = clean[13];       // adresse_municipale_format_source
    const city = clean[9];           // ville
    const province = clean[10];      // province
    const postalCode = clean[7];     // code_postal
    const lat = parseFloat(clean[16]); // latitude
    const lng = parseFloat(clean[17]); // longitude
    
    if (!name || name === '') {
      skipped++;
      continue;
    }
    
    // Vérifier si l'établissement existe déjà
    const existing = await Company.findOne({
      where: { legalName: name, city: city, province: province.toUpperCase() }
    });
    
    if (existing) {
      skipped++;
      continue;
    }
    
    const company = {
      legalName: name.substring(0, 255),
      industryName: type || 'Health Facility',
      address: address ? address.substring(0, 500) : null,
      city: city || null,
      province: province ? province.toUpperCase() : null,
      postalCode: postalCode || null,
      employeeCount: null,
      legalStatus: 'Active',
      dataCompletenessScore: 50, // Score de base pour ces données
    };
    
    // Ajouter la géolocalisation si disponible
    if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) {
      company.geoLocation = { latitude: lat, longitude: lng };
      // Bonus de score pour les données géolocalisées
      company.dataCompletenessScore = 70;
    }
    
    batch.push(company);
    
    if (batch.length >= BATCH_SIZE) {
      const result = await saveBatch(batch);
      imported += result.imported;
      skipped += result.skipped;
      console.log(`📊 Importés: ${imported} | Ignorés: ${skipped}`);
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
  console.log('📊 RÉSUMÉ IMPORT');
  console.log('='.repeat(50));
  console.log(`✅ Établissements importés: ${imported}`);
  console.log(`⏭️ Ignorés: ${skipped}`);
  
  const total = await Company.count();
  console.log(`📊 Total entreprises dans la base: ${total}`);
  
  await sequelize.close();
}

async function saveBatch(companies) {
  let imported = 0;
  let skipped = 0;
  
  for (const company of companies) {
    try {
      await Company.create(company);
      imported++;
    } catch (err) {
      skipped++;
    }
  }
  
  return { imported, skipped };
}

importHealthFacilities();