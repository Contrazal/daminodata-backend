const fs = require('fs');
const readline = require('readline');
const { sequelize } = require('../src/config/database');
const Company = require('../src/models/Company');

async function importSchools() {
  console.log('🚀 Import des établissements scolaires...\n');
  
  await sequelize.authenticate();
  console.log('✅ Connecté à PostgreSQL\n');

  const filePath = "C:\\Users\\elvis\\Downloads\\bdoee_v3_0_1.csv";   // ← À adapter
  const fileStream = fs.createReadStream(filePath, { encoding: 'utf-8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });
  
  let isFirstLine = true;
  let imported = 0;
  let skipped = 0;
  let batch = [];
  const BATCH_SIZE = 100;
  
  // Mapping des provinces
  const provinceMap = {
    'NL': 'NL', 'PE': 'PE', 'NS': 'NS', 'NB': 'NB',
    'QC': 'QC', 'ON': 'ON', 'MB': 'MB', 'SK': 'SK',
    'AB': 'AB', 'BC': 'BC', 'YT': 'YT', 'NT': 'NT', 'NU': 'NU'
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
    const name = clean[13];           // facility_name
    const type = clean[24];           // facility_type
    const address = clean[12];        // full_address
    const city = clean[16];           // addressLocality
    const provinceCode = clean[1];    // province_code
    const postalCode = clean[15];     // postalCode
    const geometry = clean[31];       // geometry (POINT)
    
    if (!name || name === '' || name === '..') {
      skipped++;
      continue;
    }
    
    // Extraire les coordonnées du geometry POINT
    let lat = null;
    let lng = null;
    if (geometry && geometry.startsWith('POINT')) {
      const match = geometry.match(/POINT\s*\(([-\d.]+)\s+([-\d.]+)\)/);
      if (match) {
        lng = parseFloat(match[1]);
        lat = parseFloat(match[2]);
      }
    }
    
    // Déterminer le secteur
    let industryName = 'Établissement scolaire';
    if (type === 'K12') industryName = 'École primaire/secondaire';
    else if (type === 'H') industryName = 'École secondaire';
    else if (type === 'I') industryName = 'École intermédiaire';
    else if (type === 'E') industryName = 'École primaire';
    else if (type === 'Technical and Vocational') industryName = 'Formation technique';
    else if (type === 'Private Institution') industryName = 'Établissement privé';
    
    const province = provinceMap[provinceCode] || provinceCode;
    
    const company = {
      legalName: name.substring(0, 255),
      industryName: industryName,
      industryCode: type === 'K12' ? '611110' : (type === 'H' ? '611110' : '611210'),
      address: address && address !== '..' ? address.substring(0, 500) : null,
      city: city && city !== '..' ? city : null,
      province: province || null,
      postalCode: postalCode && postalCode !== '..' ? postalCode : null,
      legalStatus: 'Active',
      dataCompletenessScore: 70,
    };
    
    if (lat && lng) {
      company.geoLocation = { latitude: lat, longitude: lng };
      company.dataCompletenessScore = 90;
    }
    
    batch.push(company);
    
    if (batch.length >= BATCH_SIZE) {
      for (const comp of batch) {
        try {
          const existing = await Company.findOne({
            where: { legalName: comp.legalName, city: comp.city, province: comp.province }
          });
          if (!existing) {
            await Company.create(comp);
            imported++;
          } else {
            skipped++;
          }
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
      const existing = await Company.findOne({
        where: { legalName: comp.legalName, city: comp.city, province: comp.province }
      });
      if (!existing) {
        await Company.create(comp);
        imported++;
      } else {
        skipped++;
      }
    } catch (err) {
      skipped++;
    }
  }
  
  console.log('\n' + '='.repeat(50));
  console.log('📊 RÉSUMÉ IMPORT ÉCOLES');
  console.log('='.repeat(50));
  console.log(`✅ Écoles importées: ${imported}`);
  console.log(`⏭️ Ignorées: ${skipped}`);
  
  const total = await Company.count();
  console.log(`📊 Total entreprises dans la base: ${total}`);
  
  await sequelize.close();
}

importSchools();