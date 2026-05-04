const fs = require('fs');
const readline = require('readline');
const { sequelize } = require('../src/config/database');
const Company = require('../src/models/Company');

async function importParksRecreation() {
  console.log('🚀 Import des parcs et installations récréatives...\n');
  
  await sequelize.authenticate();
  console.log('✅ Connecté à PostgreSQL\n');

  const filePath = "C:\\Users\\elvis\\Downloads\\BDOIRS._v1.0.csv";    // ← À adapter
  const fileStream = fs.createReadStream(filePath, { encoding: 'utf-8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });
  
  let isFirstLine = true;
  let imported = 0;
  let skipped = 0;
  let batch = [];
  const BATCH_SIZE = 100;
  
  // Mapping des types d'installations
  const getIndustryName = (type) => {
    if (!type || type === '..') return 'Installation récréative';
    if (type.includes('parc')) return 'Parc';
    if (type.includes('piscine')) return 'Piscine';
    if (type.includes('terrain de jeux')) return 'Terrain de jeux';
    if (type.includes('sentier')) return 'Sentier';
    if (type.includes('plage')) return 'Plage';
    return type.charAt(0).toUpperCase() + type.slice(1);
  };
  
  for await (const line of rl) {
    if (isFirstLine) {
      isFirstLine = false;
      console.log('📋 Lecture du fichier...');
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
    const name = clean[1];           // Nom_Installation
    const typeSource = clean[2];     // Type_Installation_Source
    const category = clean[3];       // Type_Installation_BDOIRS
    const address = clean[13];       // Adresse_Municipale_Format_Source
    const city = clean[11];          // Ville
    const province = clean[12];      // Prov_Terr
    const lat = parseFloat(clean[17]); // Latitude
    const lng = parseFloat(clean[18]); // Longitude
    
    if (!name || name === '' || name === '..') {
      skipped++;
      continue;
    }
    
    // Nettoyer le nom
    let cleanName = name;
    if (cleanName.startsWith("'")) cleanName = cleanName.substring(1);
    if (cleanName.endsWith("'")) cleanName = cleanName.substring(0, cleanName.length - 1);
    
    const industryName = getIndustryName(category);
    
    const company = {
      legalName: cleanName.substring(0, 255),
      industryName: industryName,
      industryCode: category === 'parc' ? '712190' : '713990',
      address: address && address !== '..' ? address.substring(0, 500) : null,
      city: city && city !== '..' ? city : null,
      province: province && province !== '..' ? province.toUpperCase() : null,
      legalStatus: 'Active',
      dataCompletenessScore: 60,
    };
    
    // Ajouter la géolocalisation
    if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) {
      company.geoLocation = { latitude: lat, longitude: lng };
      company.dataCompletenessScore = 85;
    }
    
    // Vérifier les doublons
    const existing = await Company.findOne({
      where: { legalName: company.legalName, city: company.city, province: company.province }
    });
    
    if (existing) {
      skipped++;
      continue;
    }
    
    batch.push(company);
    
    if (batch.length >= BATCH_SIZE) {
      for (const comp of batch) {
        try {
          await Company.create(comp);
          imported++;
        } catch (err) {
          skipped++;
        }
      }
      console.log(`📊 Importés: ${imported} | Ignorés: ${skipped}`);
      batch = [];
    }
  }
  
  // Dernier lot
  for (const comp of batch) {
    try {
      await Company.create(comp);
      imported++;
    } catch (err) {
      skipped++;
    }
  }
  
  console.log('\n' + '='.repeat(50));
  console.log('📊 RÉSUMÉ IMPORT PARCS');
  console.log('='.repeat(50));
  console.log(`✅ Sites importés: ${imported}`);
  console.log(`⏭️ Ignorés: ${skipped}`);
  
  const total = await Company.count();
  console.log(`📊 Total entreprises dans la base: ${total}`);
  
  await sequelize.close();
}

importParksRecreation();