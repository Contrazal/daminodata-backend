const fs = require('fs');
const readline = require('readline');
const { sequelize } = require('../src/config/database');
const Company = require('../src/models/Company');

async function importRENAv2() {
  console.log('🚀 Import RENA v2 - avec correction des infractions...\n');
  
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
  
  for await (const line of rl) {
    lineCount++;
    if (isFirstLine) {
      isFirstLine = false;
      console.log('📋 Lecture du fichier RENA...');
      continue;
    }
    
    if (!line.trim()) continue;
    
    // Parser CSV gérant les guillemets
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
    
    // Index des colonnes selon ta structure
    // 0: NEQ, 1: Nom entreprise, 2: Adresse, 3: Nom personne, 4: Personne liée, 
    // 5: Actionnaire, 6: Municipalité, 7: Inscription, 8: Fin inadmissibilité, 
    // 9: Infraction, 10: Décision AMP, 11: Informations, 12: Catégorie
    const neq = clean[0];
    const companyName = clean[1];
    const address = clean[2];
    const endDate = clean[8];  // Fin inadmissibilité
    let infraction = clean[9];  // Infraction
    const decision = clean[10];
    const info = clean[11];
    const category = clean[12];
    
    if (!neq || !companyName) {
      errors++;
      continue;
    }
    
    // Nettoyer l'infraction
    let cleanInfraction = infraction || '';
    if (cleanInfraction && cleanInfraction !== '..') {
      // Nettoyer le texte
      cleanInfraction = cleanInfraction.replace(/Description sommaire :/g, '');
      cleanInfraction = cleanInfraction.substring(0, 500);
    }
    
    // Chercher une raison plus détaillée dans Info si disponible
    let reason = cleanInfraction;
    if (info && info !== '..' && info !== '') {
      reason = cleanInfraction ? `${cleanInfraction} | ${info.substring(0, 200)}` : info.substring(0, 300);
    }
    
    // Vérifier si l'entreprise existe
    let existing = await Company.findOne({ where: { businessNumber: neq } });
    
    if (existing) {
      // Mise à jour
      existing.legalStatus = 'Non admissible';
      if (reason) existing.legalStatusReason = reason;
      if (endDate && endDate !== '..') existing.legalStatusDate = endDate;
      if (category && category !== '..') existing.legalStatusCategory = category;
      existing.dataCompletenessScore = Math.max(existing.dataCompletenessScore || 0, 60);
      await existing.save();
      updated++;
      if (updated % 50 === 0) console.log(`📊 Mis à jour: ${updated}`);
    } else {
      // Nouvelle entreprise
      let cleanName = companyName;
      // Nettoyer le nom si trop long ou avec adresse
      if (cleanName.length > 80 || cleanName.match(/[A-Z][0-9][A-Z]/)) {
        cleanName = `Entreprise ${neq}`;
      }
      cleanName = cleanName.replace(/[^\w\s\-\'\.&éèêëàâôîïçûüÿ]/g, '').substring(0, 255);
      
      try {
        const company = {
          legalName: cleanName,
          businessNumber: neq,
          address: address && address !== '..' ? address.substring(0, 500) : null,
          legalStatus: 'Non admissible',
          legalStatusReason: reason || null,
          legalStatusDate: endDate && endDate !== '..' ? endDate : null,
          legalStatusCategory: category && category !== '..' ? category : null,
          province: 'QC',
          dataCompletenessScore: 60,
        };
        
        // Extraire ville
        if (address && address !== '..') {
          const cityMatch = address.match(/([A-ZÀ-ÖØ-öø-ÿ\s\-]+?),/i);
          if (cityMatch) company.city = cityMatch[1].trim();
          const postalMatch = address.match(/[A-Z][0-9][A-Z][0-9][A-Z][0-9]/i);
          if (postalMatch) company.postalCode = postalMatch[0];
        }
        
        await Company.create(company);
        imported++;
        if (imported % 50 === 0) console.log(`📊 Importés: ${imported}`);
      } catch (err) {
        errors++;
      }
    }
  }
  
  console.log('\n' + '='.repeat(50));
  console.log('📊 RÉSUMÉ IMPORT RENA v2');
  console.log('='.repeat(50));
  console.log(`✅ Nouvelles entreprises: ${imported}`);
  console.log(`🔄 Entreprises mises à jour: ${updated}`);
  console.log(`❌ Erreurs: ${errors}`);
  console.log(`📊 Lignes traitées: ${lineCount - 1}`);
  
  const renaCount = await Company.count({ where: { legalStatus: 'Non admissible' } });
  console.log(`⚠️ Entreprises non admissibles: ${renaCount}`);
  
  await sequelize.close();
}

importRENAv2();