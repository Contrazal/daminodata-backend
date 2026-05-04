const fs = require('fs');
const { sequelize } = require('../src/config/database');
const Company = require('../src/models/Company');

async function importNEQ() {
  console.log('🚀 Import du fichier NEQ Québec...\n');
  
  await sequelize.authenticate();
  console.log('✅ Connecté à PostgreSQL\n');

  const filePath = process.argv[2];
  if (!filePath) {
    console.error('Usage: node import-neq.js <chemin_fichier.csv>');
    process.exit(1);
  }
  
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split('\n');
  
  console.log(`📊 Fichier chargé: ${lines.length} lignes\n`);
  
  // Index des colonnes NEQ
  const COL = {
    neq: 0,                    // NEQ
    legalName: 32,             // NOM_LOCLT_CONSTI
    incorporationDate: 2,      // DAT_IMMAT
    legalStatus: 6,            // COD_STAT_IMMAT
    addressLine1: 36,          // ADR_DOMCL_LIGN1_ADR
    addressLine2: 37,          // ADR_DOMCL_LIGN2_ADR
    addressLine3: 38,          // ADR_DOMCL_LIGN3_ADR
    addressLine4: 39,          // ADR_DOMCL_LIGN4_ADR
    industryCode: 17,          // COD_ACT_ECON_CAE (CAE = NAICS Québec)
    industryDesc: 19,          // DESC_ACT_ECON_ASSUJ
    city: 35,                  // Ville (dans ADR_DOMCL_ADR_DISP)
    postalCode: 39,            // Dans les adresses
  };
  
  let imported = 0;
  let skipped = 0;
  let companies = [];
  let batchSize = 100;
  
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    
    // Parser CSV
    const values = [];
    let inQuotes = false;
    let current = '';
    
    for (let j = 0; j < lines[i].length; j++) {
      const char = lines[i][j];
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
    
    const legalName = clean[COL.legalName];
    const neq = clean[COL.neq];
    
    // Ignorer les lignes sans nom ou invalides
    if (!legalName || legalName === '' || legalName === 'NON DÉCLARÉ') {
      skipped++;
      continue;
    }
    
    // Construire l'adresse complète
    let address = clean[COL.addressLine1];
    if (clean[COL.addressLine2]) address += ', ' + clean[COL.addressLine2];
    if (clean[COL.addressLine3]) address += ', ' + clean[COL.addressLine3];
    if (clean[COL.addressLine4]) address += ', ' + clean[COL.addressLine4];
    
    // Extraire ville et code postal
    let city = null;
    let postalCode = null;
    if (clean[COL.addressLine2]) {
      const cityMatch = clean[COL.addressLine2].match(/[A-ZÀ-ÖØ-öø-ÿ\s\-]+/);
      if (cityMatch) city = cityMatch[0].trim();
      const postalMatch = clean[COL.addressLine2].match(/[A-Z][0-9][A-Z] ?[0-9][A-Z][0-9]/i);
      if (postalMatch) postalCode = postalMatch[0].toUpperCase();
    }
    
    // Déterminer la province (toujours QC pour ce fichier)
    const province = 'QC';
    
    // Statut (actif/inactif)
    const legalStatus = clean[COL.legalStatus] === 'RO' ? 'Active' : 'Inactive';
    
    const company = {
      legalName: legalName,
      businessNumber: neq,  // NEQ comme identifiant
      legalStatus: legalStatus,
      incorporationDate: clean[COL.incorporationDate] || null,
      address: address || null,
      city: city,
      province: province,
      postalCode: postalCode,
      industryCode: clean[COL.industryCode] || null,
      industryName: clean[COL.industryDesc] || null,
    };
    
    companies.push(company);
    
    if (companies.length >= batchSize) {
      const result = await saveBatch(companies);
      imported += result.imported;
      skipped += result.skipped;
      console.log(`📊 ${imported} importées, ${skipped} ignorées (${Math.round(i/lines.length*100)}%)`);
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
  console.log('📊 RÉSUMÉ IMPORT NEQ');
  console.log('='.repeat(50));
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
if (require.main === module) {
  const filePath = process.argv[2];
  if (!filePath) {
    console.error('Usage: node import-neq.js <chemin_fichier.csv>');
    process.exit(1);
  }
  importNEQ();
}

module.exports = { importNEQ };