/**
 * Reference data sources registry (Phase 2a spec §3.3): the ONLY place attribution lives. The
 * methodology page's "Data sources & licenses" section is generated from this list joined with
 * public/data/reference/manifest.json (build date and table version), never written by hand.
 * Every source_id in a committed table must be here (tests/reference-data/registry.test.ts).
 *
 * Sources considered and left out (Strength Level: terms forbid it; Concept2: needs written consent;
 * FRIEND: CC BY-NC-ND, used only with the authors' permission, D-173) are documented in reference-data.md, not here.
 */

export interface ReferenceSource {
  source_id: string;
  name: string;
  publisher: string;
  url: string;
  /** The source's own version or year that the tables use. */
  source_version: string;
  license: { name: string; url: string | null; quote: string };
  /** When the license/terms were last read. */
  terms_checked: string;
  /** What ShredStack uses it for, in plain words. */
  uses: string;
  /** Who the numbers describe: shown next to every percentile from this source. */
  population_label: string;
  /** Design spec §6.2: CrossFit population 1.0, lifters (and other non-CrossFit populations) 0.7. */
  quality_weight: number;
  /** The attribution the source asks for, or our citation. */
  attribution: string;
  caveats: string[];
}

export const REFERENCE_SOURCES: ReferenceSource[] = [
  {
    source_id: "kaggle-crossfit-athletes",
    name: "CrossFit Athletes (Kaggle)",
    publisher: "Ulrik Thyge Pedersen (Kaggle upload, 2023); data collected by Sam Swift from CrossFit Games athlete profiles",
    url: "https://www.kaggle.com/datasets/ulrikthygepedersen/crossfit-athletes",
    source_version: "Kaggle version 1 (2023-03-02); profiles scraped March 2015",
    license: {
      name: "CC BY 4.0 (as labelled on Kaggle)",
      url: "https://creativecommons.org/licenses/by/4.0/",
      quote:
        "Kaggle lists the dataset under “Attribution 4.0 International (CC BY 4.0)”. The original collector asks: “If you use the data I've collected for something public, please just reference this post.”",
    },
    terms_checked: "2026-12-10",
    uses: "Back squat, deadlift, clean and jerk and snatch percentiles by sex, age group and bodyweight; Fran, Grace, Helen, Filthy Fifty, Fight Gone Bad, 400 m and 5 km percentiles by sex and age group.",
    population_label: "CrossFit Games athletes (2015 profiles)",
    quality_weight: 1.0,
    attribution:
      "Sam Swift, “CrossFit Games data 2012–2015” (swift.pw/crossfit-games-data-2012-2015), via the Kaggle dataset “Crossfit Athletes” by Ulrik Thyge Pedersen. Original data: CrossFit Games athlete profiles.",
    caveats: [
      "Self-reported and unverified.",
      "Open entrants with a profile in 2012–2015: more competitive than a typical gym member.",
      "Benchmarks aren't marked Rx or scaled.",
    ],
  },
  {
    source_id: "openpowerlifting",
    name: "OpenPowerlifting",
    publisher: "The OpenPowerlifting project",
    url: "https://www.openpowerlifting.org",
    source_version: "Bulk CSV revision 80016dd6 (2026-12-04)",
    license: {
      name: "Public domain",
      url: "https://openpowerlifting.gitlab.io/opl-csv/introduction.html",
      quote: "“All competition data available on this website are contributed to the Public Domain.”",
    },
    terms_checked: "2026-12-10",
    uses: "Back squat, bench press and deadlift percentiles for raw powerlifters, by sex, age group and bodyweight.",
    population_label: "Raw powerlifters, not CrossFitters",
    quality_weight: 0.7,
    attribution:
      "This page uses data from the OpenPowerlifting project, https://www.openpowerlifting.org. You may download a copy of the data at https://gitlab.com/openpowerlifting/opl-data.",
    caveats: ["Competitive lifters are much stronger at these lifts than a typical CrossFit population.", "Competition singles: judged depth, paused bench, sumo or conventional deadlift."],
  },
  {
    source_id: "mangine-2018",
    name: "Normative Values for Self-Reported Benchmark Workout Scores in CrossFit® Practitioners",
    publisher: "Mangine GT, Cebulla B, Feito Y. Sports Medicine – Open 4:39",
    url: "https://doi.org/10.1186/s40798-018-0156-x",
    source_version: "2018 (Table 2)",
    license: {
      name: "CC BY 4.0",
      url: "https://creativecommons.org/licenses/by/4.0/",
      quote: "“This article is distributed under the terms of the Creative Commons Attribution 4.0 International License.”",
    },
    terms_checked: "2026-12-10",
    uses: "A cross-check (and fallback) for the Fran, Grace, Helen, Filthy Fifty and Fight Gone Bad percentiles, by sex for teens, 18–34 and 35+.",
    population_label: "CrossFit Games athletes (2017 profiles)",
    quality_weight: 1.0,
    attribution: "Mangine GT, Cebulla B, Feito Y. Normative Values for Self-Reported Benchmark Workout Scores in CrossFit® Practitioners. Sports Med Open. 2018;4:39.",
    caveats: [
      "Published deciles come from a normal curve, so the extremes are unreliable.",
      "Helen is recomputed from the paper's reported means and SDs, because its table rows are misaligned.",
    ],
  },
  {
    source_id: "vickers-vertosick-2016",
    name: "An empirical study of race times in recreational endurance runners",
    publisher: "Vickers AJ, Vertosick EA. BMC Sports Science, Medicine and Rehabilitation 8:26",
    url: "https://doi.org/10.1186/s13102-016-0052-y",
    source_version: "2016 (Additional file 2)",
    license: {
      name: "Data: CC0 (article: CC BY 4.0)",
      url: "https://creativecommons.org/publicdomain/zero/1.0/",
      quote:
        "“The Creative Commons Public Domain Dedication waiver (http://creativecommons.org/publicdomain/zero/1.0/) applies to the data made available in this article, unless otherwise stated.”",
    },
    terms_checked: "2026-12-10",
    uses: "5 km run percentiles for recreational runners, by sex and age group.",
    population_label: "Recreational runners who race",
    quality_weight: 0.7,
    attribution: "Vickers AJ, Vertosick EA. An empirical study of race times in recreational endurance runners. BMC Sports Sci Med Rehabil. 2016;8:26.",
    caveats: ["Self-reported race times from a reader survey: faster than the general population.", "Older age groups are pooled (35+ for women over 50)."],
  },
  {
    source_id: "mandsager-2018",
    name: "Association of Cardiorespiratory Fitness With Long-term Mortality Among Adults Undergoing Exercise Treadmill Testing",
    publisher: "Mandsager K, Harb S, Cremer P, Phelan D, Nissen SE, Jaber W. JAMA Network Open 1(6):e183605",
    url: "https://doi.org/10.1001/jamanetworkopen.2018.3605",
    source_version: "2018 (Table 2)",
    license: {
      // The article names no CC BY version; its link goes to JAMA Network Open's open-access terms.
      name: "CC BY",
      url: "https://jamanetwork.com/journals/jamanetworkopen/pages/instructions-for-authors#SecOpenAccess",
      quote: "“This is an open access article distributed under the terms of the CC-BY License. © 2018 Mandsager K et al. JAMA Network Open.”",
    },
    terms_checked: "2026-12-11",
    uses: "Cardio fitness among everyone your age: an estimated VO2max from a 5 km or 1-mile run, placed on the paper's fitness groups by sex and decade of age.",
    population_label: "Adults referred for a clinical treadmill test (Cleveland Clinic, 1991–2014)",
    /** Not used: this table never feeds a domain (D-172). Set like the other non-CrossFit populations for completeness. */
    quality_weight: 0.7,
    attribution:
      "Mandsager K, Harb S, Cremer P, Phelan D, Nissen SE, Jaber W. Association of Cardiorespiratory Fitness With Long-term Mortality Among Adults Undergoing Exercise Treadmill Testing. JAMA Netw Open. 2018;1(6):e183605.",
    caveats: [
      "Patients referred for a treadmill test, so less fit than a healthy sample: not the average adult.",
      "Fitness is peak METs estimated from treadmill speed and grade, not measured oxygen uptake.",
      "The paper gives no group size per age band, so the whole study (122,007 patients) is shown.",
    ],
  },
  {
    source_id: "ostchega-2011",
    name: "Resting pulse rate reference data for children, adolescents, and adults: United States, 1999–2008",
    publisher: "Ostchega Y, Porter KS, Hughes J, Dillon CF, Nwankwo T. National Center for Health Statistics, National Health Statistics Reports no. 41",
    url: "https://www.cdc.gov/nchs/data/nhsr/nhsr041.pdf",
    source_version: "2011 (Tables 2 and 3)",
    license: {
      name: "Public domain (US government work)",
      url: "https://www.cdc.gov/nchs/data/nhsr/nhsr041.pdf",
      quote: "“All material appearing in this report is in the public domain and may be reproduced or copied without permission; citation as to source, however, is appreciated.”",
    },
    terms_checked: "2026-12-11",
    uses: "Health and habits: where your resting heart rate sits among US adults of your sex and age. Shown on your device only; never part of your fitness scores.",
    population_label: "US adults without a condition or medication affecting pulse (NHANES 1999–2008)",
    /** Not used: this table never feeds a domain or the questionnaire. Set like the other non-CrossFit populations for completeness. */
    quality_weight: 0.7,
    attribution:
      "Ostchega Y, Porter KS, Hughes J, Dillon CF, Nwankwo T. Resting pulse rate reference data for children, adolescents, and adults: United States, 1999–2008. National Health Statistics Reports; no 41. Hyattsville, MD: National Center for Health Statistics. 2011.",
    caveats: [
      "A seated pulse counted at the wrist by a physician; a watch's overnight resting heart rate usually reads lower.",
      "Excludes people with a current condition or medication that affects pulse, so it describes a fairly healthy US sample.",
      "Data from 1999–2008. Ages are the report's bands (20–39, 40–59, 60–79), wider than the Open's age groups.",
    ],
  },
  {
    source_id: "nhanes-2011-2014",
    name: "National Health and Nutrition Examination Survey 2011–2014: Muscle Strength – Grip Test",
    publisher: "National Center for Health Statistics, Centers for Disease Control and Prevention",
    url: "https://wwwn.cdc.gov/Nchs/Data/Nhanes/Public/2011/DataFiles/MGX_G.htm",
    source_version: "2011–2012 (MGX_G, DEMO_G) and 2013–2014 (MGX_H, DEMO_H) public-use files",
    license: {
      name: "Public domain (US government work), under the NCHS data user agreement",
      url: "https://www.cdc.gov/other/agencymaterials.html",
      quote:
        "CDC: material “is in the public domain, and may be freely used or reproduced without obtaining copyright permission.” The NCHS data user agreement asks users to use the data “for statistical reporting and analysis only” and to “make no attempt to learn the identity of any person” in them.",
    },
    terms_checked: "2026-12-11",
    uses: "Strength among everyone your age: your combined grip strength (best squeeze of each hand, added) placed among US adults of your sex and decade of age.",
    population_label: "US adults (NHANES 2011–2014, survey-weighted)",
    /** Never in a CrossFitter domain: this table feeds only "Among everyone" (D-162). Used there as the multiplier in the overall among everyone (D-203). Set like the other non-CrossFit populations. */
    quality_weight: 0.7,
    attribution:
      "Source: CDC, National Center for Health Statistics. National Health and Nutrition Examination Survey Data, 2011–2012 and 2013–2014 (Muscle Strength – Grip Test; Demographics). Hyattsville, MD. Available from the NHANES website at no charge. Use of these data doesn't imply endorsement by CDC, HHS or the US Government.",
    caveats: [
      "Combined grip: the best reading of each hand added. Squeeze each hand on its own and add the two bests to compare.",
      "Measured by trained examiners on a calibrated dynamometer; a home dynamometer may read differently.",
      "Data from 2011–2014. Ages are decades (18–19, 20–29 … 80 and over), not the Open's age groups.",
    ],
  },
  {
    source_id: "kjaer-2016",
    name: "Normative values for musculoskeletal- and neuromotor fitness in apparently healthy Norwegian adults and the association with obesity",
    publisher: "Kjær IG, Torstveit MK, Kolle E, Hansen BH, Anderssen SA. BMC Sports Science, Medicine and Rehabilitation 8:37",
    url: "https://doi.org/10.1186/s13102-016-0059-4",
    source_version: "2016, Additional file 2 (person-level data) and Additional file 1 (test protocols)",
    license: {
      name: "CC BY 4.0 (article); CC0 (data)",
      url: "https://creativecommons.org/licenses/by/4.0/",
      quote:
        "“This article is distributed under the terms of the Creative Commons Attribution 4.0 International License … The Creative Commons Public Domain Dedication waiver … applies to the data made available in this article, unless otherwise stated.”",
    },
    terms_checked: "2026-12-11",
    uses: "Stamina and flexibility among everyone your age: your modified push-ups in 40 seconds and your sit-and-reach, placed among Norwegian adults of your sex and decade of age.",
    population_label: "Norwegian adults aged 20–64 (random sample, 2009)",
    /** Never in a CrossFitter domain: this table feeds only "Among everyone" (D-162). Used there as the multiplier in the overall among everyone (D-203). Set like the other non-CrossFit populations. */
    quality_weight: 0.7,
    attribution:
      "Kjær IG, Torstveit MK, Kolle E, Hansen BH, Anderssen SA. Normative values for musculoskeletal- and neuromotor fitness in apparently healthy Norwegian adults and the association with obesity: a cross-sectional study. BMC Sports Sci Med Rehabil. 2016;8:37. Percentiles computed by ShredStack from the article's Additional file 2.",
    caveats: [
      "726 Norwegian adults; 32% of those invited took part, and they were better educated than those who didn't, so the values may run a little high.",
      "Push-ups are the study's own modified version (touch your hips, push up, put one hand on the other), in 40 seconds: not standard push-ups.",
      "Only women who could do the push-ups with a straight body are in the women's push-up rows (150 of 350), a fitter group than all women.",
      "Ages 20–64 only. Women's push-ups merge 20–39 and 50–64, where a decade has fewer than 30 women.",
    ],
  },
];

/**
 * ShredStack's own athletes (community percentiles, D-100 to D-109). Not in REFERENCE_SOURCES: that list is the
 * tables built from files under public/data/reference (methodology "Data sources & licenses"). This table is
 * built nightly from saved, consented data and served by /api/fitness-profile/community; the methodology's
 * `#community-profile` section describes it. `referenceSource()` finds it, so badges and labels work the same way.
 */
export const COMMUNITY_SOURCE: ReferenceSource = {
  source_id: "shredstack-community",
  name: "ShredStack community",
  publisher: "ShredStack LLC",
  url: "https://www.shredstack.net/tools/fitness-test/methodology#community-profile",
  source_version: "Rebuilt nightly",
  license: {
    name: "ShredStack's own aggregate data",
    url: null,
    quote: "Aggregates of results that athletes chose to save, published only for groups of at least 10 people.",
  },
  terms_checked: "2026-12-10",
  uses: "Percentiles for lifts, benchmarks, runs, rows, ski and bike where no published dataset exists, and a context line where one does.",
  population_label: "ShredStack athletes",
  /** D-106, ShredStack judgment: a small, self-selected group, so it counts like the other non-CrossFit-Games populations. */
  quality_weight: 0.7,
  attribution: "ShredStack community: measured results from athletes who chose to save them (aggregates only).",
  caveats: [
    "A small, self-selected group that grows over time, so percentiles can move.",
    "Early reads (10 to 29 people) can move a lot and don't count toward your profile.",
  ],
};

export function referenceSource(sourceId: string): ReferenceSource | undefined {
  return REFERENCE_SOURCES.find((s) => s.source_id === sourceId) ?? (sourceId === COMMUNITY_SOURCE.source_id ? COMMUNITY_SOURCE : undefined);
}
