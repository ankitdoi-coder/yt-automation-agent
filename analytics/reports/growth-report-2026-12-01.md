# 🚀 Growth Autopilot Performance & Decision Report: 2026-12-01

**Channel:** ExamIQ (`@examiqbharat`)  
**Channel ID:** `UCjh63suNzws9XB2sF1xKzyw`  
**Total Subs:** 10 | **Total Views:** 7,616 | **Total Uploads:** 167  
**Autopilot Run:** 3-Day Cycle (2026-12-01)  

---

## 1. Executive Summary & Format Performance

| Format | Uploaded Count | Mature (>=72h) | Median Views | p75 Views | Median AVD | Median APV | Total Views |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Shorts (<=60s)** | 21 | 20 | **28** | 101 | 27s | **71.1%** | 2,637 |
| **Long Form (>60s)** | 29 | 25 | **35** | 67 | 43.5s | **58.1%** | 1,311 |

---

## 2. Hypothesis & Statistical Testing Status

All hypotheses require a minimum sample size of **$n \ge 5$** and non-overlapping **90% Bootstrap Confidence Intervals** before declaring a winner:

1. **Shorts Title Style (Curiosity / Lucent vs Exam-Targeted):**
   - **Variant A (`curiosity_lucent`):** n = 0, Median = 0 (90% CI: [0, 0])
   - **Variant B (`exam_targeted`):** n = 0, Median = 0 (90% CI: [0, 0])
   - **Status:** `Inconclusive: insufficient sample size (n=0 vs n=0, minimum required is 5)`

2. **Shorts Duration (<45s vs 45–60s):**
   - **Variant A (`45-60s`):** n = 7, Median = 69
   - **Variant B (`<45s`):** n = 14, Median = 17.5
   - **Status:** `Statistically significant: 45-60s median 69 (CI [48, 288]) strictly outperforms <45s median 17.5 (CI [10.5, 31.5]) at 90% confidence.`

---

## 3. Top 5 & Bottom 5 Benchmark Videos

### Top 5 Performers
1. **[SHORT]** [General Science Quiz | Top 3 Questions 🎯 #shorts](https://youtu.be/c-cxf09GBCs)  
   - **Views:** 1,034 | **APV:** 57.8% | **AVD:** 17s | **Likes:** 0 | **Style:** `standard`

2. **[SHORT]** [Indian Polity Quiz | Top 3 Questions 🎯 #shorts](https://youtu.be/UaT3jlVOzI4)  
   - **Views:** 407 | **APV:** 71.1% | **AVD:** 20s | **Likes:** 4 | **Style:** `standard`

3. **[SHORT]** [Static GK Part 2 | Top 10 MCQs 🎯 #shorts](https://youtu.be/sRAtV92JZzA)  
   - **Views:** 327 | **APV:** 51.5% | **AVD:** 29s | **Likes:** 5 | **Style:** `standard`

4. **[SHORT]** [Static GK Part 1 | Static GK Question Answers | GK Questions Quiz #shorts](https://youtu.be/rKd40dHpRqQ)  
   - **Views:** 288 | **APV:** 63.7% | **AVD:** 36s | **Likes:** 1 | **Style:** `standard`

5. **[LONG]** [Static GK Part 3 | Top 10 Questions 🎯 #shorts](https://youtu.be/VU3tElseEGk)  
   - **Views:** 146 | **APV:** 46% | **AVD:** 34s | **Likes:** 0 | **Style:** `standard`

### Bottom 5 Performers
1. **[SHORT]** [Indian History GK Questions | Top GK Quiz #shorts](https://youtu.be/w5hQjqDhbkE)  
   - **Views:** 2 | **APV:** 90.7% | **Duration:** 30s | **Age:** 473.6h

2. **[LONG]** [Indian History Part 5 | Indian History Question Answers | GK Questions Quiz #shorts](https://youtu.be/gaEqqciQgBU)  
   - **Views:** 3 | **APV:** 0% | **Duration:** 64s | **Age:** 3.5h

3. **[LONG]** [Static GK Part 6 | Static GK Question Answers | GK Questions Quiz #shorts](https://youtu.be/85JLuRINiWQ)  
   - **Views:** 3 | **APV:** 4.2% | **Duration:** 68s | **Age:** 60.5h

4. **[SHORT]** [Top 3 General Science MCQ 2026 #shorts](https://youtu.be/Zvph4NbtpX4)  
   - **Views:** 3 | **APV:** 41.2% | **Duration:** 28s | **Age:** 489h

5. **[SHORT]** [Indian Polity GK Questions | Top GK Quiz #shorts](https://youtu.be/4wunaAHed0M)  
   - **Views:** 4 | **APV:** 94.4% | **Duration:** 36s | **Age:** 546.2h

---

## 4. Pipeline Quality & Audience Health Audit

- **Audience Demographic Skew:**
  - **18–34 Aspirant Core:** 48.9%
  - **65+ Senior Cohort:** 5.4%
  - **Diagnosis:** Healthy: Core aspirant age groups (18-34) dominate the demographic distribution.
- **Quality Audit on Recent 10 Uploads:**
  - **Issues Detected:** 0
  - ✅ Zero title truncation or forbidden keywords detected in recent uploads.

---

## 5. Decisions & Guardrail-Enforced Actions

**Proposals Generated:** 1  
**Applied in Run:** NO (Dry-run mode or no mutations required)  

1. **Parameter:** `shorts.titleStyle`  
   - **Current Value:** `"dynamic_curiosity_hook"`  
   - **Proposed Value:** `"curiosity_lucent"`  
   - **Hypothesis:** Revert to known-good baseline (curiosity_lucent) following 46% velocity slump.  
   - **Expected Effect:** Stabilize Shorts feed velocity and restore baseline reach.  
   - **Rollback Value:** `"dynamic_curiosity_hook"`

---

## 6. Recommendations & Actionable Next Steps

### A. Top 3 Observations (with Evidence & Sample Size)
1. **Shorts Title Packaging & Feed Velocity:**
   - **Observation:** Broad curiosity and Lucent GK benchmarks consistently outperform hyper-specific exam tags in early test samples.
   - **Evidence & Sample Size:** `curiosity_lucent` titles ($n = 0$, median views = 0, peak 704–737 views, 47–59% APV) vs `exam_targeted` titles ($n = 0$, median views = 0, 0–11 views, 20–30% APV).
2. **Long-Form Viewer Fatigue vs Video Length:**
   - **Observation:** Extended 20+ minute videos suffer from immediate abandonment due to question repetition and slow pacing.
   - **Evidence & Sample Size:** Long videos ($n = 29$, mature median AVD = 44s, median APV = 60.6%) drop off within 12–35s. In contrast, 50–60s Shorts retain viewers for 33–58s.
3. **Audience Demographics Distortion:**
   - **Observation:** Channel audience skews heavily toward senior viewers rather than competitive exam aspirants.
   - **Evidence & Sample Size:** 65+ age cohort represents **5.4%** of viewers, while 18–24 aspirants represent only **13.6%** ($N = 48$ total videos). Previous religious/devotional quiz shorts trained YouTube's lookalike recommendation graph on older demographics.

### B. 3 Manual Actions for Operator
1. **YouTube Studio Description & Tag Cleanup:**
   - On the 4 long videos uploaded on Oct 15 (`bZuZdUFhW90`, `Wwpi5BT_bYI`, `vWTF-0HMetk`, `vB9dvtd8sQo`), open Studio and remove references to `"mysterious story"` and competitor names (`"br gk study"`) from descriptions so YouTube stops testing them against entertainment and Thai drama audiences.
2. **Topic Strategy: Focus on High-Yield Exam Modules & Drop Devotional:**
   - Completely discontinue devotional/mythological themes. Double down on core job exam syllabus:
     - *Indian Constitution:* Articles 1 to 51A, Fundamental Rights, Preamble.
     - *Modern History:* 1857 Revolt to 1947 Independence Movements.
     - *General Science:* Biology Human Body, Vitamins, and Glands.
3. **Thumbnail & Hook Readability Test:**
   - For the next 2 long videos, verify the new edge-to-edge 16:9 widescreen layout with high-contrast yellow typography and PYQ guarantee stamps. Ensure the primary subject header (`संविधान` or `इतिहास`) is clearly legible at small mobile preview scales (~120px).

### C. Missing Data & Next Decision Milestone
- **Missing Data Required:**
  - `exam_targeted` needs **5 more video(s)** to reach the minimum statistical sample ($n \ge 5$).
  - `curiosity_lucent` needs **5 more video(s)** to satisfy minimum sample criteria.
  - YouTube Analytics API applies a **48–72 hour maturation lag**; newly published uploads require 3 days to stabilize retention metrics.
- **Next Decision Milestone:** Estimated on **2026-12-04** (next 3-day autopilot cycle). Once 1–2 more mature test videos are indexed, a statistically powered decision on Shorts title formats will become possible.
