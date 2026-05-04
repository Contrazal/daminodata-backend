const fs = require('fs');
const { sequelize } = require('../src/config/database');
const Company = require('../src/models/Company');

async function importFinal() {
  console.log('🚀 Démarrage de l\'import...\n');
  
  await sequelize.authenticate();
  console.log('✅ Connecté à PostgreSQL\n');

  const filePath = process.argv[2];
  if (!filePath) {
    console.error('Usage: node import-final.js <chemin_fichier.csv>');
    process.exit(1);
  }
  
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split('\n');
  
  console.log(`📊 Fichier chargé: ${lines.length} lignes\n`);
  
  // Index des colonnes selon ton fichier
  const COL_IDX = {
    legalName: 1,        // nom_entreprise
    tradeName: 2,        // nom_entreprise_alt
    sector: 3,           // secteur_d'activité
    naics: 9,            // SCIAN_dérivé
    latitude: 14,        // latitude
    longitude: 15,       // longitude
    address: 16,         // adresse_complète
    postalCode: 17,      // code_postal
    unit: 18,            // unité
    streetNumber: 19,    // numéro_rue
    streetName: 20,      // nom_rue
    city: 24,            // ville
    province: 25,        // prov_terr
    employees: 26,       // no_employés
    status: 27,          // statut
  };
  
  let imported = 0;
  let skipped = 0;
  let companies = [];
  
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    
    // Parser CSV en gérant les guillemets
    const values = [];
    let inQuotes = false;
    let currentValue = '';
    
    for (let j = 0; j < lines[i].length; j++) {
      const char = lines[i][j];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === ',' && !inQuotes) {
        values.push(currentValue.trim());
        currentValue = '';
      } else {
        currentValue += char;
      }
    }
    values.push(currentValue.trim());
    
    // Nettoyer les valeurs
    const cleanValues = values.map(v => v.replace(/^"|"$/g, ''));
    
    const legalName = cleanValues[COL_IDX.legalName];
    
    // Ignorer les lignes sans nom ou avec '..'
    if (!legalName || legalName === '..' || legalName === '') {
      skipped++;
      continue;
    }
    
    // Construire l'objet entreprise
    const company = {
      legalName: legalName.replace(/\.\./g, '').trim(),
      tradeName: cleanValues[COL_IDX.tradeName] === '..' ? null : cleanValues[COL_IDX.tradeName],
      address: cleanValues[COL_IDX.address] === '..' ? null : cleanValues[COL_IDX.address],
      city: cleanValues[COL_IDX.city] === '..' ? null : cleanValues[COL_IDX.city],
      province: cleanValues[COL_IDX.province] === '..' ? null : cleanValues[COL_IDX.province],
      postalCode: cleanValues[COL_IDX.postalCode] === '..' ? null : cleanValues[COL_IDX.postalCode],
      industryCode: cleanValues[COL_IDX.naics] === '..' ? null : cleanValues[COL_IDX.naics],
      industryName: cleanValues[COL_IDX.sector] === '..' ? null : cleanValues[COL_IDX.sector],
      legalStatus: cleanValues[COL_IDX.status] === '..' ? null : cleanValues[COL_IDX.status],
    };
    
    // Gérer les employés
    const employeesRaw = cleanValues[COL_IDX.employees];
    if (employeesRaw && employeesRaw !== '..' && !isNaN(parseInt(employeesRaw))) {
      company.employeeCount = parseInt(employeesRaw);
      
      if (company.employeeCount <= 10) company.employeeRange = '1-10';
      else if (company.employeeCount <= 50) company.employeeRange = '11-50';
      else if (company.employeeCount <= 200) company.employeeRange = '51-200';
      else if (company.employeeCount <= 500) company.employeeRange = '201-500';
      else company.employeeRange = '500+';
    }
    
    // Ajouter la géolocalisation
    const lat = parseFloat(cleanValues[COL_IDX.latitude]);
    const lng = parseFloat(cleanValues[COL_IDX.longitude]);
    if (!isNaN(lat) && !isNaN(lng)) {
      company.geoLocation = { latitude: lat, longitude: lng };
    }
    
    companies.push(company);
    
    // Import par lots de 100
    if (companies.length >= 100) {
      const result = await saveBatch(companies);
      imported += result.imported;
      skipped += result.skipped;
      console.log(`📊 Progression: ${imported} importées, ${skipped} ignorées (${Math.round(i/lines.length*100)}%)`);
      companies = [];
    }
  }
  
  // Dernier lot
  if (companies.length > 0) {
    const result = await saveBatch(companies);
    imported += result.imported;
    skipped += result.skipped;
  }
  
  console.log('\n' + '='.repeat(50));
  console.log('📊 RÉSUMÉ FINAL');
  console.log('='.repeat(50));
  console.log(`✅ Entreprises importées: ${imported}`);
  console.log(`⏭️ Ignorées: ${skipped}`);
  
  const total = await Company.count();
  console.log(`📊 Total dans la base: ${total}`);
  
  await sequelize.close();
}

async function saveBatch(companies) {
  let imported = 0;
  let skipped = 0;
  
  for (const company of companies) {
    try {
      // Vérifier les doublons
      const existing = await Company.findOne({
        where: {
          legalName: company.legalName,
          city: company.city,
          province: company.province
        }
      });
      
      if (!existing) {
        const newCompany = await Company.create(company);
        // Calculer le score de complétude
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
if (require.main === module) {
  const filePath = process.argv[2];
  if (!filePath) {
    console.error('Usage: node import-final.js <chemin_fichier.csv>');
    process.exit(1);
  }
  importFinal();
}

module.exports = { importFinal };