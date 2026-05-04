const fs = require('fs');
const readline = require('readline');
const { sequelize } = require('../src/config/database');
const Company = require('../src/models/Company');

async function importCulturalHeritage() {
  console.log('🚀 Import des sites culturels et patrimoniaux...\n');
  
  await sequelize.authenticate();
  console.log('✅ Connecté à PostgreSQL\n');

  const filePath = "C:\\Users\\elvis\\Downloads\\BDOICA_v1.0.csv";  // ← À adapter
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
    const type = clean[2];           // Type_Installation_Source
    const category = clean[3];       // Type_Installation_BDOICA
    const address = clean[12];       // Adresse_Municipale_Format_Source
    const city = clean[9];           // Ville
    const province = clean[10];      // Prov_Terr
    const postalCode = clean[7];     // Code_Postal
    const lat = parseFloat(clean[15]); // Latitude
    const lng = parseFloat(clean[16]); // Longitude
    
    if (!name || name === '' || name === '..') {
      skipped++;
      continue;
    }
    
    // Déterminer le secteur d'activité
    let industryName = 'Culture et patrimoine';
    if (category === 'musée') industryName = 'Musée';
    else if (category === 'galerie') industryName = 'Galerie d\'art';
    else if (category === 'bibliothèque ou archives') industryName = 'Bibliothèque';
    else if (type === 'built heritage properties') industryName = 'Site patrimonial';
    else if (type === 'historic site-building or park') industryName = 'Site historique';
    
    // Nettoyer le nom
    let cleanName = name;
    if (cleanName.startsWith("'")) cleanName = cleanName.substring(1);
    if (cleanName.endsWith("'")) cleanName = cleanName.substring(0, cleanName.length - 1);
    
    const company = {
      legalName: cleanName.substring(0, 255),
      tradeName: null,
      industryName: industryName,
      industryCode: category === 'musée' ? '712110' : (category === 'bibliothèque ou archives' ? '519120' : '712120'),
      address: address && address !== '..' ? address.substring(0, 500) : null,
      city: city && city !== '..' ? city : null,
      province: province && province !== '..' ? province.toUpperCase() : null,
      postalCode: postalCode && postalCode !== '..' ? postalCode : null,
      legalStatus: 'Active',
      dataCompletenessScore: 60,
    };
    
    // Ajouter la géolocalisation
    if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0 && lat !== undefined && lng !== undefined) {
      company.geoLocation = { latitude: lat, longitude: lng };
      company.dataCompletenessScore = 85;
      company.address = company.address || `${lat},${lng}`;
    }
    
    // Vérifier si existe déjà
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
  console.log('📊 RÉSUMÉ IMPORT CULTUREL');
  console.log('='.repeat(50));
  console.log(`✅ Sites importés: ${imported}`);
  console.log(`⏭️ Ignorés: ${skipped}`);
  
  const total = await Company.count();
  console.log(`📊 Total entreprises dans la base: ${total}`);
  
  await sequelize.close();
}

importCulturalHeritage();