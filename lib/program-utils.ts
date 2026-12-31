export const calculateObjectiveMonthlyStats = (
    targetObjId: string,
    programData: any,
    OBJECTIVES: any[],
    executedInspections: any[],
    hhcRecords: any[],
    evidenceRecords: any[],
    pmaRecords: any[],
    atsRecords: any[],
    petarRecords: any[],
    detourRecords: any[],
    simulacroRecords: any[],
    brigadistaRecords: any[],
    risstmaRecords: any[],
    reporteAcRecords: any[],
    pesajeRecords: any[] = [],
    inspectionsSubprograms: any = null,
    auditRecords: any[] = [],
    monitoreoRecords: any[] = []
) => {
    const currentList = (programData && programData[targetObjId]) || [];
    const currentObj = OBJECTIVES.find((o: any) => o.id === targetObjId);
    const currentObjLabel = currentObj?.label || '';
    const grouped: Record<string, Record<string, { programmed: number[]; executed: number[]; executionRecords: Record<number, any[]> }>> = {};

    const normalize = (s: string) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const getWords = (s: string) => s.split(/\s+/).filter((w: string) => w.length > 2);
    const isSubset = (subset: string[], superset: string[]) => {
        return subset.every(subWord => superset.some(superWord => superWord.includes(subWord) || subWord.includes(superWord)));
    };

    const getMonthFromStr = (dateStr: any) => {
        if (!dateStr || typeof dateStr !== 'string') return -1;
        if (dateStr.includes('-')) {
            const parts = dateStr.split('-');
            if (parts.length >= 2) return parseInt(parts[1], 10) - 1;
        }
        if (dateStr.includes('/')) {
            const parts = dateStr.split('/');
            if (parts.length >= 2) return parseInt(parts[1], 10) - 1;
        }
        const d = new Date(dateStr);
        return isNaN(d.getTime()) ? -1 : d.getMonth();
    };

    const hasEvidence = (r: any): boolean => {
        if (!r) return false;
        const pdf = r.evidencePdf || r.evidence_pdf || r.pdfUrl || r.fileUrl || r.file_url || r.evidenceUrl || r.evidence_url || r.fileUrls || r.file_urls;
        if (pdf) {
            if (typeof pdf === 'string' && pdf.trim().length > 10 && !pdf.includes('undefined') && !pdf.includes('null')) return true;
            if (Array.isArray(pdf) && pdf.length > 0) {
                return pdf.some((url: string) => typeof url === 'string' && url.trim().length > 10 && !url.includes('undefined') && !url.includes('null'));
            }
        }
        let imgs = r.evidenceImgs || r.evidence_imgs || r.images || r.imageUrl || r.files;
        if (imgs) {
            if (typeof imgs === 'string' && imgs.trim().startsWith('[') && imgs.trim().endsWith(']')) {
                try { imgs = JSON.parse(imgs); } catch {}
            }
            if (Array.isArray(imgs)) {
                return imgs.some((url: string) => typeof url === 'string' && url.trim().length > 10 && !url.includes('undefined') && !url.includes('null'));
            }
            if (typeof imgs === 'string' && imgs.trim().length > 10 && !imgs.includes('undefined') && !imgs.includes('null')) return true;
        }
        return false;
    };

    const baseAreas = ['SEGURIDAD', 'MEDIO AMBIENTE', 'SALUD'];
    baseAreas.forEach(a => (grouped[a] = {}));

    // 1. Actividades programadas del Programa Anual
    currentList.forEach((item: any) => {
        const area = (item.area || 'SEGURIDAD').toUpperCase();
        let key = baseAreas.find(a => area.includes(a));
        if (!key) {
            key = 'OTROS';
            if (!grouped['OTROS']) grouped['OTROS'] = {};
        }
        if (!grouped[key][item.description]) {
            grouped[key][item.description] = {
                programmed: new Array(12).fill(0),
                executed: new Array(12).fill(0),
                executionRecords: {}
            };
        }
        let m = -1;
        if (item.date && typeof item.date === 'string' && item.date.includes('-')) {
            const parts = item.date.split('-');
            if (parts.length === 3) m = parseInt(parts[1], 10) - 1;
        }
        if (m === -1) {
            try {
                const d = new Date(item.date);
                if (!isNaN(d.getTime())) m = d.getMonth();
            } catch {}
        }
        if (m >= 0 && m <= 11) {
            grouped[key][item.description].programmed[m]++;
            if (item.status === 'Realizado' || (Number(item.compliance) || 0) >= 100) {
                grouped[key][item.description].executed[m]++;
            }
        }
    });

    const descCache: Record<string, { norm: string; words: string[] }> = {};
    for (const area in grouped) {
        for (const desc in grouped[area]) {
            const dNorm = normalize(desc);
            descCache[desc] = { norm: dNorm, words: getWords(dNorm) };
        }
    }

    const findMatch = (areaKey: string, searchStr: string) => {
        if (!grouped[areaKey]) return null;
        const tNorm = normalize(searchStr || '');
        const tWords = getWords(tNorm);
        if (tWords.length === 0) return null;

        return Object.keys(grouped[areaKey]).find(desc => {
            const cache = descCache[desc];
            if (!cache) return false;
            if (cache.norm === tNorm) return true;
            if (cache.words.length === 0) return false;
            return isSubset(cache.words, tWords) || isSubset(tWords, cache.words);
        }) || null;
    };

    const pushExec = (areaKey: string, rowKey: string, m: number, rec: any) => {
        grouped[areaKey][rowKey].executed[m]++;
        if (!grouped[areaKey][rowKey].executionRecords[m]) grouped[areaKey][rowKey].executionRecords[m] = [];
        grouped[areaKey][rowKey].executionRecords[m].push(rec);
    };

    // 2. Inspecciones ejecutadas
    executedInspections.forEach((exec: any) => {
        const m = getMonthFromStr(exec.date);
        if (m < 0 || m > 11 || !hasEvidence(exec)) return;

        let targetArea = 'obj3';
        let searchKeyword = 'seguridad';
        const t = (exec.inspectionType || '').toLowerCase();
        if (t.includes('botiquin') || t.includes('campamento') || t.includes('cocina') || t.includes('comedor')) {
            targetArea = 'obj5';
            searchKeyword = 'salud';
        } else if (t.includes('derrame')) {
            targetArea = 'obj7';
            searchKeyword = 'ambiente';
        }

        for (const areaKey in grouped) {
            let match = findMatch(areaKey, exec.inspectionType);
            if (!match && targetObjId === targetArea) {
                const keys = Object.keys(grouped[areaKey]);
                match = keys.find(k => k.toLowerCase().includes(searchKeyword) || k.toLowerCase().includes('inspeccion')) || null;
            }
            if (match) pushExec(areaKey, match, m, { ...exec, _type: 'INSPECTION' });
        }
    });

    // 3. HHC Records
    hhcRecords.forEach((hhc: any) => {
        const m = getMonthFromStr(hhc.date);
        if (m < 0 || m > 11 || !hasEvidence(hhc)) return;
        for (const areaKey in grouped) {
            const match = findMatch(areaKey, hhc.tema);
            if (match) pushExec(areaKey, match, m, { ...hhc, _type: 'HHC' });
        }
    });

    // OBJ 02 (Capacitación): fila macro alimentada por HHC (1 por mes cumplido)
    if (targetObjId === 'obj2') {
        for (const areaKey in grouped) {
            const keys = Object.keys(grouped[areaKey]);
            const mainTrainKey = keys.find(k => k.toLowerCase().includes('capacita') || k.toLowerCase().includes('programa anual')) || keys[0];
            if (mainTrainKey) {
                for (let m = 0; m < 12; m++) {
                    const monthHhc = hhcRecords.filter((h: any) => getMonthFromStr(h.date) === m && hasEvidence(h));
                    const isProg = grouped[areaKey][mainTrainKey].programmed[m] > 0;
                    if (isProg && monthHhc.length > 0) {
                        grouped[areaKey][mainTrainKey].executed[m] = 1;
                    } else {
                        grouped[areaKey][mainTrainKey].executed[m] = 0;
                    }
                }
            }
        }
    }

    // OBJ 03 (Inspecciones de Seguridad): fila macro alimentada por F-SIG-067 e inspecciones
    if (targetObjId === 'obj3') {
        for (const areaKey in grouped) {
            const keys = Object.keys(grouped[areaKey]);
            const mainInspKey = keys.find(k => k.toLowerCase().includes('planeadas') || (k.toLowerCase().includes('inspeccion') && k.toLowerCase().includes('seguridad'))) || keys[0];
            if (mainInspKey) {
                const subProgs = inspectionsSubprograms
                    ? [
                        inspectionsSubprograms.subprog_insp_seguridad,
                        inspectionsSubprograms.subprog_insp_ma,
                        inspectionsSubprograms.subprog_insp_salud,
                        inspectionsSubprograms.subprog_insp_scsst
                    ].filter(Boolean)
                    : [];

                for (let m = 0; m < 12; m++) {
                    let subTotE = 0;
                    subProgs.forEach((prog: any) => {
                        (prog?.items || []).forEach((it: any) => {
                            const pVal = it.programmed?.[m] || 0;
                            if (pVal > 0) subTotE += (it.executed?.[m] || 0);
                        });
                    });
                    const monthInspections = executedInspections.filter((i: any) => getMonthFromStr(i.date) === m && hasEvidence(i));
                    const isProg = grouped[areaKey][mainInspKey].programmed[m] > 0;
                    const hasExecution = subTotE > 0 || monthInspections.length > 0;
                    grouped[areaKey][mainInspKey].executed[m] = (isProg && hasExecution) ? 1 : 0;
                }
            }
        }
    }

    // 4. Evidence Center Records (SCSST, EMO, Auditorías, Matriz Legal, etc.)
    evidenceRecords.forEach((ev: any) => {
        const objIdNum = targetObjId.replace('obj', '');
        const isEmoMatch = (targetObjId === 'obj5') && (ev.type?.toUpperCase() === 'EMO' || ev.category?.toUpperCase().includes('EMO'));
        const evActLow = String(ev.activity || '').toLowerCase();
        const evDescLow = String(ev.description || '').toLowerCase();
        const isScsstTrimestralMatch = (targetObjId === 'obj3') && (
            (String(ev.objective || '').toUpperCase().includes('OBJ 01') || String(ev.objective || '').toUpperCase().includes('OBJ 1') || evActLow.includes('scsst') || evDescLow.includes('scsst') || evActLow.includes('subcomit') || evDescLow.includes('subcomit')) &&
            (evActLow.includes('inspecci') || evDescLow.includes('inspecci')) &&
            !(evActLow.includes('informe') && !evActLow.includes('inspecci'))
        );

        const evObj = String(ev.objective || '').toUpperCase().replace(/\s+/g, '');
        const targetObjNorm = targetObjId.toUpperCase();
        const targetObjAlt = `OBJ${objIdNum.padStart(2, '0')}`;
        const isMatch = isEmoMatch || isScsstTrimestralMatch || (ev.objective && (
            currentObjLabel.toUpperCase().includes(evObj) ||
            evObj.includes(objIdNum) ||
            evObj === targetObjNorm ||
            evObj === targetObjAlt
        ));
        if (!isMatch) return;

        const m = getMonthFromStr(ev.date);
        if (m < 0 || m > 11 || !hasEvidence(ev)) return;

        for (const areaKey in grouped) {
            const actSearch = ev.activity || ev.description || (isEmoMatch ? 'EMO' : '');

            // OBJ 03: Inspecciones Trimestrales SCSST
            if (isScsstTrimestralMatch) {
                const trimRowKey = Object.keys(grouped[areaKey]).find(k => {
                    const l = k.toLowerCase();
                    return l.includes('trimestral') || l.includes('scsst') || l.includes('subcomit');
                });
                if (trimRowKey) {
                    pushExec(areaKey, trimRowKey, m, { ...ev, _type: 'EVIDENCE' });
                    break;
                }
            }

            // OBJ 01: Mapeo inteligente SCSST (Plan SSTMA, Reuniones, Acuerdos)
            if (targetObjId === 'obj1') {
                const normAct = actSearch.toLowerCase();
                let targetAct = actSearch;
                if (normAct.includes('aprobaci') || normAct.includes('revisi') || normAct.includes('plan sst') || normAct.includes('plan de emergencia') || normAct.includes('planes de salud') || normAct.includes('objetivos estrat')) {
                    const actRowKey = Object.keys(grouped[areaKey]).find(k => k.toLowerCase().includes('aprobaci') || k.toLowerCase().includes('revisi') || k.toLowerCase().includes('plan sst'));
                    targetAct = actRowKey || 'Elaboración, revisión y aprobación del Plan SSTMA, Programa Anual y Objetivos Estratégicos por el SCSST';
                } else if (normAct.includes('reuni') || normAct.includes('ordinaria')) {
                    const meetRowKey = Object.keys(grouped[areaKey]).find(k => k.toLowerCase().includes('reuni') || k.toLowerCase().includes('ordinaria'));
                    targetAct = meetRowKey || 'Realizar reuniones ordinarias mensuales del Subcomité de SST (SCSST)';
                } else if (normAct.includes('acuerdo')) {
                    const acRowKey = Object.keys(grouped[areaKey]).find(k => k.toLowerCase().includes('acuerdo'));
                    targetAct = acRowKey || 'Seguimiento mensual de acuerdos del Subcomité de SST (Indicador: ≥ 90% acuerdos cerrados)';
                }

                const match = findMatch(areaKey, targetAct);
                if (match) pushExec(areaKey, match, m, { ...ev, _type: 'EVIDENCE' });

                const hasAcuerdos = (ev.acuerdos_total !== null && ev.acuerdos_total !== undefined && Number(ev.acuerdos_total) > 0) ||
                    (ev.acuerdos_cerrados !== null && ev.acuerdos_cerrados !== undefined && Number(ev.acuerdos_cerrados) > 0) ||
                    (ev.description && ev.description.includes('[Acuerdos:'));

                if (hasAcuerdos && !targetAct.toLowerCase().includes('acuerdo')) {
                    const acuerdosKey = Object.keys(grouped[areaKey]).find(k => k.toLowerCase().includes('acuerdo'));
                    if (acuerdosKey) pushExec(areaKey, acuerdosKey, m, { ...ev, _type: 'EVIDENCE' });
                }
                continue;
            }

            const match = findMatch(areaKey, actSearch);
            if (match) pushExec(areaKey, match, m, { ...ev, _type: 'EVIDENCE' });
        }
    });

    // Transformar contabilidad de Acuerdos del Subcomité (OBJ 01) en 1 cuando está cumplido
    if (targetObjId === 'obj1') {
        for (const areaKey in grouped) {
            const acuerdosKey = Object.keys(grouped[areaKey]).find(k => k.toLowerCase().includes('acuerdo'));
            if (acuerdosKey) {
                for (let m = 0; m < 12; m++) {
                    const recs = grouped[areaKey][acuerdosKey].executionRecords[m] || [];
                    if (recs.length > 0) {
                        let mTotal = 0;
                        let mCerrados = 0;
                        recs.forEach((r: any) => {
                            if (r.acuerdos_total !== null && r.acuerdos_total !== undefined && !isNaN(Number(r.acuerdos_total))) {
                                mTotal += Number(r.acuerdos_total);
                            } else if (r.description) {
                                const match = r.description.match(/\[Acuerdos:\s*(\d+)\/(\d+)/i);
                                if (match) mTotal += Number(match[2]);
                            }
                            if (r.acuerdos_cerrados !== null && r.acuerdos_cerrados !== undefined && !isNaN(Number(r.acuerdos_cerrados))) {
                                mCerrados += Number(r.acuerdos_cerrados);
                            } else if (r.description) {
                                const match = r.description.match(/\[Acuerdos:\s*(\d+)\/(\d+)/i);
                                if (match) mCerrados += Number(match[1]);
                            }
                        });
                        const isCumplido = (mTotal > 0 && (mCerrados / mTotal) >= 0.9) || (mTotal > 0 && mCerrados >= mTotal) || (mCerrados > 0);
                        grouped[areaKey][acuerdosKey].executed[m] = isCumplido ? 1 : 0;
                    } else {
                        grouped[areaKey][acuerdosKey].executed[m] = 0;
                    }
                }
            }
        }
    }

    // 5. PMA Records
    pmaRecords.forEach((pma: any) => {
        if (targetObjId !== 'obj7' && targetObjId !== 'obj8') return;
        const m = getMonthFromStr(pma.date);
        if (m < 0 || m > 11 || !hasEvidence(pma)) return;
        for (const areaKey in grouped) {
            const match = findMatch(areaKey, pma.category || pma.description);
            if (match) pushExec(areaKey, match, m, { ...pma, _type: 'PMA' });
        }
    });

    const isTrainingActivity = (name: string) => {
        const n = name.toUpperCase();
        return n.includes('CAP.') || n.includes('CAPACITACI') || n.includes('INDUCCI') || n.includes('ENTRENAMIENTO') || n.includes('FORMACION');
    };

    // 6. ATS Records
    atsRecords.forEach((ats: any) => {
        if (targetObjId === 'obj2') return;
        const m = getMonthFromStr(ats.date);
        if (m < 0 || m > 11 || !hasEvidence(ats)) return;
        for (const areaKey in grouped) {
            const match = findMatch(areaKey, 'ATS');
            if (match && !isTrainingActivity(match)) pushExec(areaKey, match, m, { ...ats, _type: 'ATS' });
        }
    });

    // 7. PETAR Records
    petarRecords.forEach((petar: any) => {
        if (targetObjId === 'obj2') return;
        const m = getMonthFromStr(petar.date);
        if (m < 0 || m > 11 || !hasEvidence(petar)) return;
        for (const areaKey in grouped) {
            const match = findMatch(areaKey, petar.type || 'PETAR');
            if (match && !isTrainingActivity(match)) pushExec(areaKey, match, m, { ...petar, _type: 'PETAR' });
        }
    });

    // 8. Control de Documentos de Gestión (desvio-records)
    detourRecords.forEach((det: any) => {
        if (targetObjId === 'obj2') return;
        const m = getMonthFromStr(det.date);
        if (m < 0 || m > 11 || !hasEvidence(det)) return;

        const catRaw = normalize(det.category || '');
        const catId = String(det.category || '').toUpperCase().trim();
        let mappedObjId: string | null = null;
        let matchPredicate: ((descNorm: string) => boolean) | null = null;

        if (catId === 'PLAN_ANUAL' || catRaw.includes('passt') || catRaw.includes('plan anual')) {
            mappedObjId = 'obj1';
            matchPredicate = d => d.includes('plan sstma') || d.includes('programa anual') || d.includes('passt') || d.includes('aprobacion');
        } else if (
            catId === 'IPERC' || catId === 'MAPAS_RIESGO' || catId === 'PROCEDIMIENTOS' ||
            catRaw.includes('iperc') || catRaw.includes('mapa') || catRaw.includes('procedimiento') || catRaw.includes('pets')
        ) {
            mappedObjId = 'obj4';
            matchPredicate = d => d.includes('iperc') || d.includes('mapas de riesgo') || d.includes('mapa de riesgo') || d.includes('procedim') || d.includes('pets');
        } else if (catId === 'PLAN_CONTINGENCIA' || catRaw.includes('contingencia') || catRaw.includes('emergencia')) {
            mappedObjId = 'obj6';
            matchPredicate = d => (d.includes('plan de preparacion') || d.includes('contingencia') || d.includes('emergencia')) && !d.includes('simulacro');
        } else if (
            catId === 'IIAS' || catId === 'CUADRO_RESUMEN_IMPACTOS' || catId === 'MATRIZ_ASPECTOS_AMBIENTALES' ||
            catRaw.includes('iias') || catRaw.includes('impacto') || catRaw.includes('aspecto')
        ) {
            mappedObjId = 'obj7';
            matchPredicate = d => d.includes('aspecto') || d.includes('impacto') || d.includes('iaa') || d.includes('iias');
        }

        if (mappedObjId && targetObjId !== mappedObjId) return;

        for (const areaKey in grouped) {
            let match: string | null = null;
            if (matchPredicate) {
                match = Object.keys(grouped[areaKey]).find(desc => matchPredicate!(normalize(desc))) || null;
            }
            if (!match && !mappedObjId) {
                match = findMatch(areaKey, det.category || 'Documento de Gestión');
            }
            if (match && !isTrainingActivity(match)) {
                pushExec(areaKey, match, m, { ...det, _type: 'DETOUR' });
                break;
            }
        }
    });

    // 9. Simulacro Records
    simulacroRecords.forEach((sim: any) => {
        if (targetObjId !== 'obj6' && targetObjId !== 'obj10') return;
        const m = getMonthFromStr(sim.date);
        if (m < 0 || m > 11 || !hasEvidence(sim)) return;
        for (const areaKey in grouped) {
            const match = Object.keys(grouped[areaKey]).find(desc => desc.toLowerCase().includes('simulacro')) || findMatch(areaKey, sim.drillType || 'Simulacro');
            if (match) pushExec(areaKey, match, m, { ...sim, _type: 'SIMULACRO' });
        }
    });

    // 10. Brigadista Records
    brigadistaRecords.forEach((bri: any) => {
        if (targetObjId !== 'obj6' && targetObjId !== 'obj11') return;
        const m = getMonthFromStr(bri.date);
        if (m < 0 || m > 11 || !hasEvidence(bri)) return;
        for (const areaKey in grouped) {
            const match = Object.keys(grouped[areaKey]).find(desc => desc.toLowerCase().includes('brigada') && !desc.toLowerCase().includes('simulacro'));
            if (match) pushExec(areaKey, match, m, { ...bri, _type: 'BRIGADISTA' });
        }
    });

    // 11. RISSTMA Records
    risstmaRecords.forEach((ris: any) => {
        if (!ris || !ris.date) return;
        const m = getMonthFromStr(ris.date);
        if (m < 0 || m > 11 || !hasEvidence(ris)) return;
        for (const areaKey in grouped) {
            const match = findMatch(areaKey, ris.type || 'RISSTMA');
            if (match) pushExec(areaKey, match, m, { ...ris, _type: 'RISSTMA' });
        }
    });

    // 12. Reporte A/C (TOP) Records (OBJ 04)
    reporteAcRecords.forEach((rac: any) => {
        const m = getMonthFromStr(rac.date);
        if (m < 0 || m > 11) return;
        for (const areaKey in grouped) {
            let match: string | null = null;
            if (targetObjId === 'obj4') {
                const keys = Object.keys(grouped[areaKey]);
                match = keys.find(k => {
                    const l = k.toLowerCase();
                    return (l.includes('seguimiento') && l.includes('cierre')) ||
                        (l.includes('actos') && l.includes('condiciones')) ||
                        l.includes('reporte');
                }) || null;
            }
            if (!match) match = findMatch(areaKey, rac.acto || rac.condicion || 'A/C');
            if (match) {
                if (!grouped[areaKey][match].executionRecords[m]) grouped[areaKey][match].executionRecords[m] = [];
                grouped[areaKey][match].executionRecords[m].push({ ...rac, _type: 'REPORTE_AC' });
                break;
            }
        }
    });

    if (targetObjId === 'obj4') {
        for (const areaKey in grouped) {
            const keys = Object.keys(grouped[areaKey]);
            const acRowKey = keys.find(k => {
                const l = k.toLowerCase();
                return (l.includes('seguimiento') && l.includes('cierre')) ||
                    (l.includes('actos') && l.includes('condiciones')) ||
                    l.includes('reporte');
            });
            if (acRowKey) {
                for (let m = 0; m < 12; m++) {
                    const recs = grouped[areaKey][acRowKey].executionRecords[m] || [];
                    grouped[areaKey][acRowKey].executed[m] = recs.length;
                }
            }
        }
    }

    // 13. Pesaje de Residuos (F-SIG-031) -> OBJ 07
    if (targetObjId === 'obj7' && Array.isArray(pesajeRecords) && pesajeRecords.length > 0) {
        for (const areaKey in grouped) {
            const resRowKey = Object.keys(grouped[areaKey]).find(k => {
                const l = k.toLowerCase();
                return l.includes('residuos') || l.includes('segregaci') || l.includes('acopio') || l.includes('manifiestos');
            });
            if (!resRowKey) continue;
            for (let m = 0; m < 12; m++) {
                const monthPesajes = pesajeRecords.filter((r: any) => getMonthFromStr(r.date) === m);
                if (monthPesajes.length > 0) {
                    grouped[areaKey][resRowKey].executed[m] = Math.max(grouped[areaKey][resRowKey].executed[m] || 0, 1);
                }
            }
        }
    }

    // 14. Auditoría del Sistema de Gestión (/api/informes-records) -> OBJ 09
    if (targetObjId === 'obj9' && Array.isArray(auditRecords) && auditRecords.length > 0) {
        const FULL_MONTH_NAMES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
        auditRecords.forEach((aud: any) => {
            const normMonth = aud.month ? normalize(String(aud.month)).toUpperCase() : '';
            const monthNameIdx = normMonth ? FULL_MONTH_NAMES.indexOf(normMonth) : -1;
            const m = monthNameIdx >= 0 ? monthNameIdx : getMonthFromStr(aud.date);
            if (m < 0 || m > 11) return;

            for (const areaKey in grouped) {
                const auditRowKey = Object.keys(grouped[areaKey]).find(k => {
                    const l = normalize(k);
                    return l.includes('auditoria') || l.includes('sistema de gestion') || (l.includes('revision') && l.includes('direccion'));
                });
                if (!auditRowKey) continue;
                pushExec(areaKey, auditRowKey, m, { ...aud, _type: 'AUDITORIA' });
                break;
            }
        });
    }

    // 15. Monitoreos Ocupacionales (/api/monitoreos) -> OBJ 05
    if (targetObjId === 'obj5' && Array.isArray(monitoreoRecords) && monitoreoRecords.length > 0) {
        monitoreoRecords.forEach((mon: any) => {
            const m = getMonthFromStr(mon.date);
            if (m < 0 || m > 11) return;

            for (const areaKey in grouped) {
                const monRowKey = Object.keys(grouped[areaKey]).find(k => {
                    const l = normalize(k);
                    return l.includes('monitoreo') || l.includes('higiene ocupacional') || l.includes('agentes ocupacionales');
                });
                if (!monRowKey) continue;
                pushExec(areaKey, monRowKey, m, { ...mon, _type: 'MONITOREO' });
                break;
            }
        });
    }

    // Consolidar totales mensuales con el mismo tope mensual (fulfilled = min(P, E)) que usa Programa Anual
    const monthlyData = Array.from({ length: 12 }, () => ({ P: 0, E: 0, fulfilled: 0 }));
    for (const areaKey in grouped) {
        for (const desc in grouped[areaKey]) {
            for (let m = 0; m < 12; m++) {
                const p = grouped[areaKey][desc].programmed[m] || 0;
                const e = grouped[areaKey][desc].executed[m] || 0;
                monthlyData[m].P += p;
                monthlyData[m].E += e;
                monthlyData[m].fulfilled += Math.min(p, e);
            }
        }
    }

    return monthlyData;
};
