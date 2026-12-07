
// ======================================================================
// V1.2 — RELATION CONSISTENCY
//
// The four relations are defined by what is left over on each side:
//   nothing left on either side      -> co-extensive
//   only ESRS has something left     -> narrower
//   only the instrument has          -> broader
//   both have                        -> partial
//
// Every row already records those leftovers in its own esrsOnly and fwOnly
// fields. In 94 rows the asserted relation contradicted them: the row said
// "narrower" (a subset) while its own fwOnly field listed requirements ESRS
// does not ask for, or said "broader" while its esrsOnly field was not empty.
//
// This pass recomputes the relation from the row's own two fields. It adds
// no new judgement: the evidence is text the row already carried. The
// asserted value is kept in scopeRelAsserted and shown beside the corrected
// one. A row is left alone where a field is an open question rather than a
// statement, and where a human reading says the text is not an addition.
// ======================================================================
const REL_SIDE_EMPTY = /^\s*(none|n\/a|not applicable|nothing)\b/i;
const REL_SIDE_OPEN  = /^\s*(open question|unknown|possible|none binding)\b/i;
const REL_FIX_SKIP = {
  at_hschg: "fwOnly describes a narrower material scope than the German act, which is a restriction, not a requirement ESRS lacks."
};
function relFromFields(r){
  if(REL_SIDE_OPEN.test(r.esrsOnly||"") || REL_SIDE_OPEN.test(r.fwOnly||"")) return null;
  const eo = !REL_SIDE_EMPTY.test(r.esrsOnly||""), fo = !REL_SIDE_EMPTY.test(r.fwOnly||"");
  return (eo&&fo) ? "partial" : eo ? "narrower" : fo ? "broader" : "coext";
}
const REL_CORRECTED = [];
rows.forEach(r=>{
  if(REL_FIX_SKIP[r.fw]) return;
  const c = relFromFields(r);
  if(!c || c===r.scopeRel) return;
  r.scopeRelAsserted = r.scopeRel;
  r.scopeRel = c;
  REL_CORRECTED.push({fw:r.fw, esrs:r.esrs, asserted:r.scopeRelAsserted, corrected:c});
});
const REL_WORD = {narrower:"narrower", broader:"broader", partial:"partial overlap", coext:"co-extensive"};
function relCorrectionNote(r){
  if(!r.scopeRelAsserted) return null;
  return r.scopeRelAsserted==="narrower"
    ? `Asserted narrower, corrected to ${REL_WORD[r.scopeRel]}. Narrower means a subset, with nothing on the instrument's side that ESRS lacks. This row's own framework-only field lists such requirements, so the two cannot both hold. Corrected from the row's own fields, not from an element-by-element decomposition.`
    : `Asserted ${REL_WORD[r.scopeRelAsserted]}, corrected to ${REL_WORD[r.scopeRel]}. This row's own ESRS-only and framework-only fields both list requirements the other side lacks, which is the definition of partial overlap. Corrected from the row's own fields, not from an element-by-element decomposition.`;
}

// ======================================================================
// V1.2 — THE TEN REMAINING SINGLE-NODE AXES, broken into their own articles.
//
// Each module is one obligation with its article reference. Every ESRS bridge
// is a reasoned reading; no official mapping exists for any of them. The
// modules of each axis together bridge to exactly the ESRS modules that
// instrument's leg-A rows already reach, so the two layers stay reconciled.
// Where an obligation plausibly reaches a module with no leg-A row, it is
// left unbridged and the question is stated in the note rather than asserted.
// Article numbers for the IEPR, the PPWR and IED Art. 14a/27d were checked
// against EUR-Lex and Commission pages on 7 Dec 2026; the rest are from the
// instruments' known structure and are not yet re-verified.
// ======================================================================
(function(){
  const R = " ESRS bridge is a reasoned reading of the obligation against the module; no official mapping exists.";
  const S = (id, label, full, bridge, url, mods) => {
    SPINES[id] = {label, full, bridge, bridgeUrl:url, self:[id], modules:mods};
    if(typeof SPINE_ORDER!=="undefined" && !SPINE_ORDER.includes(id)) SPINE_ORDER.push(id);
  };
  const m = (id, code, name, pillar, esrs, note) => ({id, code, name, pillar, esrs, v:"reasoned", n:note+R});
  const x = (id, code, name, pillar, note) => ({id, code, name, pillar, esrs:[], v:"not-covered", n:note});
  const q = (id, code, name, pillar, note) => ({id, code, name, pillar, esrs:[], v:"reasoned", n:note});

  S("ets","EU ETS obligations","Directive 2003/87/EC establishing the EU Emissions Trading System.",
    "Organised by the operator's permit, monitoring, verification and surrender duties.",
    "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32003L0087",[
    x("ets_permit","Art. 4-6","Greenhouse gas emissions permit","Permit","Arts. 4-6 require a permit before an Annex I activity is carried out. A permit is held, not disclosed: no ESRS module asks for it."),
    m("ets_alloc","Art. 10a-10b","Free allocation and its conditions","Allocation",["e1"],"Arts. 10a-10b govern free allocation, including the conditions tied to energy-audit measures and climate-neutrality plans."),
    m("ets_mrv","Art. 14","Monitoring and annual emissions report","Monitoring and reporting",["e1"],"Art. 14 and the Monitoring and Reporting Regulation require an annual report of verified installation emissions."),
    m("ets_verif","Art. 15","Verification of the emissions report","Monitoring and reporting",["e1"],"Art. 15 requires the report to be verified by an accredited verifier."),
    m("ets_surr","Art. 12(3)","Surrender of allowances","Compliance",["e1"],"Art. 12(3) requires allowances equal to verified emissions to be surrendered each year.")
  ]);

  S("ied","IED obligations","Directive 2010/75/EU on industrial emissions, as amended by Directive (EU) 2024/1785.",
    "Organised by the permit, its conditions, monitoring, the management system and site closure.",
    "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32010L0075",[
    x("ied_permit","Art. 4-5","Permit to operate","Permit","Arts. 4-5 require a permit before an Annex I installation operates. A permit is held, not disclosed: no ESRS module asks for it."),
    m("ied_elv","Art. 14-15","Permit conditions, emission limit values and BAT","Permit conditions",["e2","e3"],"Arts. 14-15 set emission limit values for air and water on the basis of BAT conclusions."),
    m("ied_mon","Art. 14(1), 16","Monitoring and annual compliance reporting","Monitoring",["e2","e3"],"Arts. 14(1) and 16 require emissions monitoring and regular reporting of the results to the competent authority."),
    m("ied_ems","Art. 14a","Environmental management system","Management",["e2","e3"],"Art. 14a, inserted by Directive (EU) 2024/1785, requires an environmental management system per installation by 1 July 2027. A simplification proposal affecting it was under negotiation in 2026; check its current form."),
    q("ied_transf","Art. 27d","Transformation plan","Management","Art. 27d requires an indicative transformation plan towards a clean, circular and climate-neutral industry within the management system. Open question: this points to E1 and E5 transition planning, but no leg-A row connects the IED to either, so it is left unbridged rather than asserted."),
    m("ied_close","Art. 22","Site closure and baseline report","Closure",["e2"],"Art. 22 requires a baseline report on soil and groundwater contamination and remediation on closure.")
  ]);

  S("iepr","IEPR reporting duties","Regulation (EU) 2024/1244 on reporting of environmental data from industrial installations, replacing the E-PRTR.",
    "Organised by the five categories of data an operator reports under Art. 6(1).",
    "https://eur-lex.europa.eu/eli/reg/2024/1244/oj",[
    m("iepr_rel","Art. 6(1)(a)","Releases of pollutants to air, water and land","Operator reporting",["e2"],"Art. 6(1)(a) covers releases of the Annex II pollutants."),
    q("iepr_waste","Art. 6(1)(b)","Off-site transfers of waste","Operator reporting","Art. 6(1)(b) covers off-site transfers of waste. Open question already in the coverage review: this points to E5 alongside E2, but no leg-A row exists, so it is left unbridged."),
    m("iepr_ww","Art. 6(1)(c)","Off-site transfers of pollutants in waste water","Operator reporting",["e2"],"Art. 6(1)(c) covers pollutants in waste water sent off-site for treatment."),
    q("iepr_res","Art. 6(1)(d)","Use of water, energy and relevant raw materials","Operator reporting","Art. 6(1)(d) covers resource use. Open question: this points to E3, E1 energy and E5, but no leg-A row exists, so it is left unbridged."),
    x("iepr_ctx","Art. 6(1)(e)","Contextual information","Operator reporting","Art. 6(1)(e) covers contextual information used to interpret the reported data. No ESRS module asks for it per installation.")
  ]);

  S("ppwr","PPWR obligations","Regulation (EU) 2025/40 on packaging and packaging waste.",
    "Organised by the sustainability requirements for packaging, labelling, re-use and producer responsibility.",
    "https://eur-lex.europa.eu/eli/reg/2025/40/oj/eng",[
    q("ppwr_subst","Art. 5","Requirements for substances in packaging","Sustainability requirements","Art. 5 restricts substances of concern in packaging. Open question: this points to E2, but no leg-A row connects the PPWR to E2, so it is left unbridged."),
    m("ppwr_recyc","Art. 6","Recyclable packaging","Sustainability requirements",["e5"],"Art. 6 requires all packaging to be recyclable, graded by recyclability performance."),
    m("ppwr_rc","Art. 7","Minimum recycled content in plastic packaging","Sustainability requirements",["e5"],"Art. 7 sets minimum recycled-content shares for plastic packaging."),
    m("ppwr_min","Art. 10","Packaging minimisation","Sustainability requirements",["e5"],"Art. 10 requires weight and volume to be reduced to the minimum necessary."),
    m("ppwr_label","Art. 12","Labelling of packaging","Information",["s4"],"Art. 12 requires harmonised consumer-facing labels on material composition and sorting."),
    m("ppwr_reuse","Art. 29","Re-use targets","Re-use",["e5"],"Art. 29 sets re-use targets for transport, sales and beverage packaging."),
    m("ppwr_epr","Art. 44-45","Register of producers and extended producer responsibility","Producer responsibility",["e5"],"Art. 44 requires registration in each Member State's producer register with reporting of packaging placed on the market; Art. 45 sets extended producer responsibility.")
  ]);

  S("paytransparency","Pay Transparency obligations","Directive (EU) 2023/970 on pay transparency.",
    "Organised by the hiring, information, reporting and assessment duties.",
    "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32023L0970",[
    x("pt_hire","Art. 5","Pay transparency before employment","Hiring","Art. 5 requires the pay range to be given to applicants and bans salary-history questions. ESRS S1 does not ask for it."),
    m("pt_set","Art. 6","Transparency of pay setting and progression","Information",["s1"],"Art. 6 requires the criteria for pay, pay levels and progression to be accessible to workers."),
    x("pt_info","Art. 7","Workers' right to information","Information","Art. 7 gives each worker a right to pay-level information by sex for comparable work. It is an individual right, not a disclosure ESRS S1 carries."),
    m("pt_rep","Art. 9","Reporting on the gender pay gap","Reporting",["s1"],"Art. 9 requires the gender pay gap to be reported to the monitoring body, at a frequency set by headcount."),
    x("pt_jpa","Art. 10","Joint pay assessment","Assessment","Art. 10 requires a joint pay assessment where an unexplained gap of 5% or more is not remedied. ESRS S1 has no counterpart duty.")
  ]);

  S("whistleblower","Whistleblower Directive obligations","Directive (EU) 2019/1937 on the protection of persons who report breaches of Union law.",
    "Organised by material scope, the internal and external channels and the protections.",
    "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32019L1937",[
    m("wb_scope","Art. 2","Material scope, incl. consumer protection and product safety","Scope",["s4"],"Art. 2 and the Annex list the areas of Union law covered, among them consumer protection and product safety."),
    m("wb_int","Art. 8-9","Internal reporting channels and follow-up","Channels",["g1"],"Arts. 8-9 require entities with 50 or more workers to run an internal channel with set acknowledgement and feedback deadlines."),
    x("wb_ext","Art. 10-13","External reporting to competent authorities","Channels","Arts. 10-13 bind the Member State authorities that receive external reports, not the reporting undertaking."),
    m("wb_conf","Art. 16","Duty of confidentiality","Protection",["g1"],"Art. 16 protects the identity of the reporting person."),
    m("wb_ret","Art. 19-21","Prohibition of retaliation and protection measures","Protection",["g1"],"Arts. 19-21 prohibit retaliation and set the protection measures.")
  ]);

  S("crrpillar3","CRR Pillar 3 ESG disclosures","Regulation (EU) No 575/2013, Art. 449a, with the ESG disclosure templates of the implementing technical standards.",
    "Organised by the qualitative tables and quantitative templates a bank publishes. Template numbering follows the ESG disclosure standards; check it against Implementing Regulation (EU) 2024/3172.",
    "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32013R0575",[
    m("p3_qual","Tables 1-3","Qualitative information on environmental, social and governance risk","Qualitative",["esrs2"],"Three tables on how the bank's strategy, governance and risk management address ESG risk."),
    m("p3_t1","Template 1","Banking book transition risk: exposures by sector, emissions and maturity","Transition risk",["esrs2","e1"],"Exposures to counterparties by sector with their financed emissions."),
    m("p3_t2","Template 2","Loans secured on immovable property: energy efficiency of collateral","Transition risk",["e1"],"Exposures by energy-performance band of the collateral."),
    m("p3_t3","Template 3","Alignment metrics","Transition risk",["e1"],"Sector alignment of the portfolio against a decarbonisation pathway."),
    m("p3_t5","Template 5","Exposures subject to physical risk","Physical risk",["e1"],"Exposures by geography and sector exposed to chronic and acute climate hazards."),
    x("p3_gar","Templates 6-9","Green asset ratio and banking book taxonomy alignment ratio","Taxonomy alignment","These templates rest on counterparties' EU Taxonomy Art. 8 KPIs, not on an ESRS module.")
  ]);

  S("benchreg","Benchmark Regulation ESG and climate duties","Regulation (EU) 2016/1011 with Delegated Regulations (EU) 2020/1816 and 2020/1818.",
    "Organised by the administrator's ESG disclosures and the minimum standards for climate benchmarks.",
    "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32016R1011",[
    m("br_meth","Art. 13(1)(d)","Methodology: how ESG factors are reflected","ESG disclosure",["esrs2"],"Art. 13(1)(d) requires an explanation of how the methodology reflects ESG factors."),
    m("br_stmt","Art. 27(2a) + DR 2020/1816","Benchmark statement: ESG factors","ESG disclosure",["esrs2","e1","s1","s2","s3","s4","g1"],"Art. 27(2a) and Annex II of Delegated Regulation (EU) 2020/1816 list the environmental, social and governance factors to be published, drawn from constituents' own disclosures."),
    m("br_tgt","DR 2020/1818 Art. 6","Constituents setting GHG reduction targets","Climate benchmarks",["e1"],"Art. 6 lets administrators weight up constituents that publish emission-reduction targets."),
    m("br_traj","DR 2020/1818 Art. 7","Decarbonisation trajectory","Climate benchmarks",["e1"],"Art. 7 sets the year-on-year decarbonisation trajectory of a climate benchmark."),
    m("br_excl","DR 2020/1818 Art. 12","Exclusions for Paris-aligned benchmarks","Climate benchmarks",["esrs2"],"Art. 12 excludes constituents by involvement in controversial weapons, tobacco and fossil-fuel activities and by breaches of international norms.")
  ]);

  S("climatelaw","European Climate Law provisions","Regulation (EU) 2021/1119 establishing the framework for achieving climate neutrality.",
    "Organised by the Union objective, the intermediate targets, adaptation and the review machinery. It binds the Union and Member States, not companies.",
    "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32021R1119",[
    m("cl_obj","Art. 2","Climate-neutrality objective for 2050","Objective",["e1"],"Art. 2(1) sets the Union-wide objective that E1 transition plans are read against."),
    m("cl_tgt","Art. 4","Intermediate Union climate targets","Objective",["e1"],"Art. 4 sets the 2030 target and the process for the 2040 target."),
    m("cl_adapt","Art. 5","Adaptation to climate change","Adaptation",["e1"],"Art. 5 requires continuous progress on adaptation by the Union and Member States."),
    x("cl_gov","Art. 3, 6-8","Scientific advisory board and assessment of progress","Review","These articles bind the Union institutions and Member States only.")
  ]);

  S("sbti","SBTi Net-Zero Standard requirements","Science Based Targets initiative, Corporate Net-Zero Standard.",
    "Organised by the standard's target types. A revised version of the standard has been in development; check which version applies.",
    "https://sciencebasedtargets.org/net-zero",[
    m("sbti_nt","Near-term","Near-term science-based targets","Targets",["e1"],"Targets for 5 to 10 years covering Scopes 1, 2 and, above a threshold, 3."),
    m("sbti_lt","Long-term","Long-term science-based targets","Targets",["e1"],"Deep reductions by 2050 at the latest."),
    m("sbti_neu","Neutralisation","Neutralisation of residual emissions","Residual emissions",["e1"],"Permanent removals to counterbalance residual emissions at net zero."),
    m("sbti_bvcm","BVCM","Beyond value chain mitigation","Residual emissions",["e1"],"Recommended, not required: mitigation outside the value chain during the transition."),
    q("sbti_flag","FLAG","Forest, land and agriculture targets","Targets","Separate targets for land-related emissions. Open question already in the coverage review: this points to E4 as well as E1, but no leg-A row exists, so it is left unbridged.")
  ]);
})();
const BUILD = {version:"V1.2", date:"7 Dec 2026"};

