// DOG stock PLC program. This is the program text the line ships with.
// Aliases for every I/O point are built from io.js so the two never drift.
(function (root) {
  const DOG = root.DOG = root.DOG || {};
  const IO = DOG.IO;

  const TAGS = `
TAG HMI_Start BOOL "HMI line start button, on while pressed"
TAG HMI_Stop BOOL "HMI line stop button, on while pressed"
TAG HMI_Reset BOOL "HMI fault reset button, on while pressed"
TAG HMI_DogHold BOOL "HMI hold for the robot dog. It listens over radio"
TAG Line_Auto BOOL "Line is in auto"
TAG Reset_ONS BOOL "One shot storage for the reset button"
TAG Reset_Pulse BOOL "Reset, on for one scan"
TAG ZA_Power_OK BOOL "Zone A robots and drives have power"
TAG ZB_Power_OK BOOL "Zone B robots and drives have power"
TAG ZA_Alarm BOOL "Alarm active in ST1, zone A or the conveyor"
TAG ZB_Alarm BOOL "Alarm active in zone B or ST5"
TAG Any_Alarm BOOL "Any alarm active"
TAG Flash TIMER 500 "Flasher timer for the amber lights"
TAG Flash_Bit BOOL "Flashes at 1 Hz"
TAG Dogs_Built COUNTER 999999 "Finished dogs that walked off the test pad"
TAG Arm1 ROBOT "Robot arm 1, welds the knee brackets on legs 1 and 2"
TAG Arm2 ROBOT "Robot arm 2, welds the knee brackets on legs 3 and 4"
TAG Arm3 ROBOT "Robot arm 3, lifts the 4 welded legs off the turntable onto a pallet"
TAG Arm4 ROBOT "Robot arm 4, holds the front legs at the hips (prog 1 left, prog 2 right). Done means holding at the hip"
TAG Arm5 ROBOT "Robot arm 5, holds the back legs at the hips (prog 1 left, prog 2 right). Done means holding at the hip"
TAG Arm6 ROBOT "Robot arm 6, drives the front hip bolts (prog 1-4)"
TAG Arm7 ROBOT "Robot arm 7, drives the back hip bolts (prog 1-4)"
TAG TT_Back_Clear BOOL 1 "Weld side of the turntable is empty, OK to index"
TAG TT_Back_Loaded BOOL "Weld side has fresh legs waiting to be welded"
TAG TT_Back_Welded BOOL "Weld side legs are welded, waiting for Robot arm 3"
TAG ST1_Step DINT "ST1 sequence step"
TAG ST1_LastStep DINT "ST1 step last scan"
TAG ST1_StepChg BOOL "ST1 step changed this scan"
TAG ST1_Run BOOL "ST1 allowed to run"
TAG ST1_StartReq BOOL "Dog pressed start, waiting to index"
TAG ST1_AllSeated BOOL "All four legs down in the load nest"
TAG ST1_TO TIMER 8000 "ST1 step timeout"
TAG ST1_SeatTO TIMER 3000 "Start pressed, but a leg isn't seated"
TAG ST1_LCTO TIMER 5000 "Start waiting with the curtain blocked"
TAG ST1_HomeTO TIMER 8000 "Table not locked at a stop while ST1 sits at step 0"
TAG ST2_Step DINT "ST2 sequence step"
TAG ST2_LastStep DINT "ST2 step last scan"
TAG ST2_StepChg BOOL "ST2 step changed this scan"
TAG ST2_Run BOOL "ST2 allowed to run"
TAG ST2_TO TIMER 30000 "ST2 step timeout"
TAG ST3_Step DINT "ST3 sequence step"
TAG ST3_LastStep DINT "ST3 step last scan"
TAG ST3_StepChg BOOL "ST3 step changed this scan"
TAG ST3_Run BOOL "ST3 allowed to run"
TAG ST3_TO TIMER 20000 "ST3 step timeout"
TAG ST3_NestDly TIMER 500 "Weld nest has to read empty this long"
TAG ST3_NestTO TIMER 4000 "Weld nest still reads a part after unload"
TAG ST3_PalTO TIMER 20000 "Welded legs waiting on an empty pallet"
TAG CV_PE_TO TIMER 6000 "Conveyor eye blocked too long"
TAG ST4_Step DINT "ST4 sequence step"
TAG ST4_LastStep DINT "ST4 step last scan"
TAG ST4_StepChg BOOL "ST4 step changed this scan"
TAG ST4_Run BOOL "ST4 allowed to run"
TAG ST4_TO TIMER 15000 "ST4 step timeout"
TAG ST4_Pair DINT "Leg pair being fitted, 1 = left legs, 2 = right legs"
TAG ST4_BoltNo DINT "Bolt 1 or 2 on the current hip"
TAG ST4_BProg DINT "Bolter program number, (pair - 1) x 2 + bolt"
TAG ST4_AllLegs BOOL "All four pallet leg sensors made"
TAG ST4_AnyLeg BOOL "At least one pallet leg sensor made"
TAG ST4_LegTO TIMER 2000 "Pallet has some legs but not all"
TAG ST4_BodyTO TIMER 20000 "Full pallet waiting on a body"
TAG ST4_EmptyDly TIMER 500 "Empty pallet confirm"
TAG ST4_BodyOut BOOL "New dog has left the nest"
TAG ST5_Step DINT "ST5 sequence step"
TAG ST5_LastStep DINT "ST5 step last scan"
TAG ST5_StepChg BOOL "ST5 step changed this scan"
TAG ST5_Run BOOL "ST5 allowed to run"
TAG ST5_TO TIMER 20000 "ST5 step timeout"
TAG ALM_ZA_Gate BOOL "Zone A gate open"
TAG ALM_ZB_Gate BOOL "Zone B gate open"
TAG ALM_ZA_LOTO BOOL "Zone A disconnect off"
TAG ALM_ZB_LOTO BOOL "Zone B disconnect off"
TAG ALM_ST1_Index BOOL "ST1 turntable index timeout"
TAG ALM_ST1_Seat BOOL "ST1 start pressed, but a leg isn't seated"
TAG ALM_ST1_LC BOOL "ST1 light curtain blocked with a start waiting"
TAG ALM_ST2_TO BOOL "ST2 weld step timeout"
TAG ALM_Arm1 BOOL "Robot arm 1 (welder) faulted"
TAG ALM_Arm2 BOOL "Robot arm 2 (welder) faulted"
TAG ALM_ST3_TO BOOL "ST3 transfer step timeout"
TAG ALM_ST3_Nest BOOL "ST3 weld nest still reads a part after unload"
TAG ALM_ST3_Pal BOOL "ST3 waiting on an empty pallet at the stop"
TAG ALM_Arm3 BOOL "Robot arm 3 (leg lifter) faulted"
TAG ALM_CV_PE BOOL "Conveyor eye blocked over 6 s"
TAG ALM_CV_OL BOOL "Conveyor motor overload tripped"
TAG ALM_ST4_TO BOOL "ST4 marriage step timeout"
TAG ALM_ST4_Legs BOOL "ST4 pallet leg check failed"
TAG ALM_ST4_Body BOOL "ST4 full pallet but no body at the nest"
TAG ALM_Arm4 BOOL "Robot arm 4 (leg placer) faulted"
TAG ALM_Arm5 BOOL "Robot arm 5 (leg placer) faulted"
TAG ALM_Arm6 BOOL "Robot arm 6 (bolter) faulted"
TAG ALM_Arm7 BOOL "Robot arm 7 (bolter) faulted"
TAG ALM_ST5_TO BOOL "ST5 test pad step timeout"`;

  const stepTimer = (st, ms) => `RC: Step timer. Restarts every time the step changes.
${'%'}: NEQ(${st}_Step,${st}_LastStep)OTE(${st}_StepChg);
${'%'}: XIC(${st}_Run)NEQ(${st}_Step,0)XIO(${st}_StepChg)TON(${st}_TO,${ms},0);
${'%'}: MOV(${st}_Step,${st}_LastStep);`;

  const ALMS = ['ALM_ZA_Gate', 'ALM_ZB_Gate', 'ALM_ZA_LOTO', 'ALM_ZB_LOTO', 'ALM_ST1_Index', 'ALM_ST1_Seat', 'ALM_ST1_LC', 'ALM_ST2_TO', 'ALM_Arm1', 'ALM_Arm2',
    'ALM_ST3_TO', 'ALM_ST3_Nest', 'ALM_ST3_Pal', 'ALM_Arm3', 'ALM_CV_PE', 'ALM_CV_OL', 'ALM_ST4_TO', 'ALM_ST4_Legs', 'ALM_ST4_Body', 'ALM_Arm4', 'ALM_Arm5', 'ALM_Arm6', 'ALM_Arm7', 'ALM_ST5_TO'];
  const ZA = ALMS.filter(a => /_(ZA|ST1|ST2|Arm1|Arm2|ST3|Arm3|CV)_?/.test(a + '_'));
  const ZB = ALMS.filter(a => ZA.indexOf(a) < 0);
  const br = list => '[' + list.join(',') + ']';

  const PROGS = `
PROGRAM MainProgram "Runs the whole line. MainRoutine jumps to each section with a JSR, top to bottom, every scan."
ROUTINE MainRoutine "The controller only scans this one by itself. Every other routine runs because a JSR here calls it."
RC: Line mode, reset, stack lights.
%: JSR(Line_Control);
RC: Reads the hardwired safety circuit.
%: JSR(Safety);
RC: Turntable.
%: JSR(ST1_Load);
RC: Weld side of the turntable.
%: JSR(ST2_Weld);
RC: Robot arm 3 lifts the 4 welded legs off the turntable onto a pallet, then the pallet goes.
%: JSR(ST3_Transfer);
RC: Pallet conveyor between the zones, with a lowerator and a return under the top.
%: JSR(CV_Conveyor);
RC: Marriage.
%: JSR(ST4_Marry);
RC: Test pad.
%: JSR(ST5_Outfeed);
RC: Latches the alarms the HMI shows.
%: JSR(Alarms);

ROUTINE Line_Control "Line mode, reset, stack lights"
RC: Zone A has power when its safety relay is made and the disconnect is on.
%: XIC(ZA_Safety_OK)XIC(ZA_Disc_On)OTE(ZA_Power_OK);
RC: Same for zone B.
%: XIC(ZB_Safety_OK)XIC(ZB_Disc_On)OTE(ZB_Power_OK);
RC: Start the line from the HMI. Both zones need power.
%: XIC(HMI_Start)XIC(ZA_Power_OK)XIC(ZB_Power_OK)OTL(Line_Auto);
RC: Stop from the HMI, or drop out of auto when a zone loses power.
%: [XIC(HMI_Stop),XIO(ZA_Power_OK),XIO(ZB_Power_OK)]OTU(Line_Auto);
RC: Reset button gives one pulse. Alarms clear at the end of the scan.
%: XIC(HMI_Reset)ONS(Reset_ONS)OTE(Reset_Pulse);
RC: Reset pulse also clears robot faults.
%: XIC(Reset_Pulse)[OTE(Arm1.Cmd_Reset),OTE(Arm2.Cmd_Reset),OTE(Arm3.Cmd_Reset),OTE(Arm4.Cmd_Reset),OTE(Arm5.Cmd_Reset),OTE(Arm6.Cmd_Reset),OTE(Arm7.Cmd_Reset)];
RC: Free running 500 ms timer for the flasher.
%: XIO(Flash.DN)TON(Flash,1000,0);
%: GRT(Flash.ACC,500)OTE(Flash_Bit);
RC: Zone A stack light. Green when running, flashing amber when stopped, red on an alarm.
%: XIC(Line_Auto)XIO(ZA_Alarm)OTE(ZA_Stack_Green);
%: XIO(Line_Auto)XIO(ZA_Alarm)XIC(Flash_Bit)OTE(ZA_Stack_Amber);
%: XIC(ZA_Alarm)OTE(ZA_Stack_Red);
RC: Zone B stack light, same idea.
%: XIC(Line_Auto)XIO(ZB_Alarm)OTE(ZB_Stack_Green);
%: XIO(Line_Auto)XIO(ZB_Alarm)XIC(Flash_Bit)OTE(ZB_Stack_Amber);
%: XIC(ZB_Alarm)OTE(ZB_Stack_Red);

ROUTINE Safety "Reads the hardwired safety circuit. The safety relays do the stopping, this only reports it."
RC: Gate open on zone A. Latches until the gate is shut and reset is pressed.
%: XIO(ZA_Gate_Closed)OTL(ALM_ZA_Gate);
RC: Gate open on zone B.
%: XIO(ZB_Gate_Closed)OTL(ALM_ZB_Gate);
RC: Zone A disconnect off, the zone is locked out or someone turned it off.
%: XIO(ZA_Disc_On)OTL(ALM_ZA_LOTO);
RC: Zone B disconnect off.
%: XIO(ZB_Disc_On)OTL(ALM_ZB_LOTO);

ROUTINE ST1_Load "Turntable. The robot dog loads 4 legs on the front side and presses both start buttons, then the table turns 180 to the weld side."
RC: All four legs down in the load nest.
%: XIC(ST1_Leg1_Seated)XIC(ST1_Leg2_Seated)XIC(ST1_Leg3_Seated)XIC(ST1_Leg4_Seated)OTE(ST1_AllSeated);
RC: ST1 may run: auto, zone A powered, no ST1 alarm.
%: XIC(Line_Auto)XIC(ZA_Power_OK)XIO(ALM_ST1_Index)XIO(ALM_ST1_Seat)XIO(ALM_ST1_LC)OTE(ST1_Run);
RC: Green lamp tells the dog it may load: table locked at a stop and no start waiting.
%: XIC(Line_Auto)EQU(ST1_Step,0)XIC(TT_InPos)XIC(TT_Pin_In)XIO(ST1_StartReq)OTE(ST1_LoadOK_Lamp);
RC: Both start buttons together latch a start request.
%: XIC(ST1_StartPB_L)XIC(ST1_StartPB_R)XIC(Line_Auto)EQU(ST1_Step,0)OTL(ST1_StartReq);
RC: Start got pressed on an empty nest. Reset forgets it, so the green lamp comes back and the dog can load.
%: XIC(Reset_Pulse)EQU(ST1_Step,0)XIO(ST1_Leg1_Seated)XIO(ST1_Leg2_Seated)XIO(ST1_Leg3_Seated)XIO(ST1_Leg4_Seated)OTU(ST1_StartReq);
RC: Step 0 to 10. Start waiting, all legs seated, curtain clear, weld side empty, table locked.
%: XIC(ST1_Run)EQU(ST1_Step,0)XIC(ST1_StartReq)XIC(ST1_AllSeated)XIC(ST1_LC_Clear)XIC(TT_Back_Clear)XIC(TT_InPos)XIC(TT_Pin_In)MOV(10,ST1_Step);
RC: Steps 10 to 25. Hold the lock pin out until the table is at the next stop.
%: [EQU(ST1_Step,10),EQU(ST1_Step,20),EQU(ST1_Step,25)XIO(TT_InPos)]XIC(ST1_Run)OTE(TT_Unlock_Sol);
RC: Step 10 to 20. Pin is out.
%: XIC(ST1_Run)EQU(ST1_Step,10)XIC(TT_Pin_Out)MOV(20,ST1_Step);
RC: Steps 20 and 25. Run the table. Curtain blocked stops it.
%: [EQU(ST1_Step,20),EQU(ST1_Step,25)]XIC(ST1_Run)XIC(ST1_LC_Clear)OTE(TT_Run);
RC: Step 20 to 25. Table has left the stop.
%: XIC(ST1_Run)EQU(ST1_Step,20)XIO(TT_InPos)MOV(25,ST1_Step);
RC: Step 25 to 30. Table reached the next stop. Drive stops, pin drops in.
%: XIC(ST1_Run)EQU(ST1_Step,25)XIC(TT_InPos)MOV(30,ST1_Step);
RC: Step 30 to 0. Pin is in. The weld side now has fresh legs.
%: XIC(ST1_Run)EQU(ST1_Step,30)XIC(TT_Pin_In)[OTU(ST1_StartReq),OTU(TT_Back_Clear),OTL(TT_Back_Loaded),MOV(0,ST1_Step)];
${stepTimer('ST1', 8000)}
RC: Step 0 watchdog. At step 0 the table should always be at a stop with the pin in. 8 s without either one and ST1 alarms, so a dead pin or in-position sensor can't leave the line sitting there with no alarm.
%: XIC(ST1_Run)EQU(ST1_Step,0)[XIO(TT_InPos),XIO(TT_Pin_In)]TON(ST1_HomeTO,8000,0);
RC: Start pressed, but a leg still isn't seated after 3 s.
%: XIC(ST1_Run)XIC(ST1_StartReq)XIO(ST1_AllSeated)EQU(ST1_Step,0)TON(ST1_SeatTO,3000,0);
RC: Curtain blocked for 5 s with a start waiting.
%: XIC(ST1_Run)XIC(ST1_StartReq)XIO(ST1_LC_Clear)EQU(ST1_Step,0)TON(ST1_LCTO,5000,0);

ROUTINE ST2_Weld "Weld side of the turntable. Robot arm 1 and Robot arm 2 weld the knee bracket on 2 legs each."
RC: ST2 may run.
%: XIC(Line_Auto)XIC(ZA_Power_OK)XIO(ALM_ST2_TO)XIO(ALM_Arm1)XIO(ALM_Arm2)OTE(ST2_Run);
RC: Step 0 to 10. Fresh legs on the weld side, table locked and not moving, both robots home.
%: XIC(ST2_Run)EQU(ST2_Step,0)XIC(TT_Back_Loaded)EQU(ST1_Step,0)XIC(TT_Pin_In)XIC(Arm1.Sts_Home)XIC(Arm2.Sts_Home)MOV(10,ST2_Step);
RC: Step 10. Both robots run program 1, weld two knee brackets each.
%: EQU(ST2_Step,10)[MOV(1,Arm1.Cmd_Prog),MOV(1,Arm2.Cmd_Prog)];
RC: Start stays on while they work. Dropping it makes the robots hold where they are.
%: EQU(ST2_Step,10)XIC(ST2_Run)[OTE(Arm1.Cmd_Start),OTE(Arm2.Cmd_Start)];
RC: Step 10 to 20. Both robots done.
%: XIC(ST2_Run)EQU(ST2_Step,10)XIC(Arm1.Sts_Done)XIC(Arm2.Sts_Done)MOV(20,ST2_Step);
RC: Step 20 to 0. Legs are welded, hand them to ST3.
%: EQU(ST2_Step,20)[OTU(TT_Back_Loaded),OTL(TT_Back_Welded),MOV(0,ST2_Step)];
${stepTimer('ST2', 30000)}

ROUTINE ST3_Transfer "Robot arm 3 lifts the 4 welded legs off the turntable onto a pallet, then the pallet goes."
RC: ST3 may run.
%: XIC(Line_Auto)XIC(ZA_Power_OK)XIO(ALM_ST3_TO)XIO(ALM_ST3_Nest)XIO(ALM_ST3_Pal)XIO(ALM_Arm3)OTE(ST3_Run);
RC: Step 0 to 10. Welded legs waiting, table still, pallet at the stop, Robot arm 3 home.
%: XIC(ST3_Run)EQU(ST3_Step,0)XIC(TT_Back_Welded)EQU(ST1_Step,0)XIC(ST3_Pal_Pres)XIC(Arm3.Sts_Home)MOV(10,ST3_Step);
RC: Welded legs waiting but no pallet at the stop for 20 s.
%: XIC(ST3_Run)EQU(ST3_Step,0)XIC(TT_Back_Welded)XIO(ST3_Pal_Pres)TON(ST3_PalTO,20000,0);
RC: Step 10. Robot arm 3 runs program 1, nest to pallet.
%: EQU(ST3_Step,10)MOV(1,Arm3.Cmd_Prog);
%: EQU(ST3_Step,10)XIC(ST3_Run)OTE(Arm3.Cmd_Start);
RC: Robot arm 3 won't place on a pallet that already has legs (fault code 24). Reset sends that pallet on, so the next one can come in empty.
%: EQU(ST3_Step,10)XIC(Reset_Pulse)EQU(Arm3.Sts_Code,24)MOV(30,ST3_Step);
RC: Step 10 to 20. Robot arm 3 is done.
%: XIC(ST3_Run)EQU(ST3_Step,10)XIC(Arm3.Sts_Done)MOV(20,ST3_Step);
RC: Step 20. The weld nest sensor has to read empty for half a second.
%: XIC(ST3_Run)EQU(ST3_Step,20)XIO(ST2_Nest_PX)TON(ST3_NestDly,500,0);
RC: Step 20 to 30. Nest is empty, the table may index again.
%: EQU(ST3_Step,20)XIC(ST3_NestDly.DN)[OTU(TT_Back_Welded),OTL(TT_Back_Clear),MOV(30,ST3_Step)];
RC: Nest still reads a part 4 s after Robot arm 3 took the legs.
%: XIC(ST3_Run)EQU(ST3_Step,20)XIC(ST2_Nest_PX)TON(ST3_NestTO,4000,0);
RC: Step 30. Drop the stop and let the loaded pallet go.
%: EQU(ST3_Step,30)XIC(ST3_Run)OTE(ST3_Stop_Down);
RC: Step 30 to 0. Pallet gone.
%: XIC(ST3_Run)EQU(ST3_Step,30)XIO(ST3_Pal_Pres)MOV(0,ST3_Step);
${stepTimer('ST3', 20000)}

ROUTINE CV_Conveyor "Pallet conveyor between the zones, with a lowerator and a return under the top."
RC: Conveyor runs in auto unless it has jammed or tripped.
%: XIC(Line_Auto)XIC(CV_OL_OK)XIO(ALM_CV_PE)XIO(ALM_CV_OL)OTE(CV_Run);
RC: A pallet takes about a second to pass the conveyor eye. Six seconds blocked means a jam.
%: XIC(CV_Run)XIC(CV_PE_Mid)TON(CV_PE_TO,6000,0);

ROUTINE ST4_Marry "Marriage. Robot arms 4 and 5 hold the legs at the hips. The bolt feeders blow bolts up to Robot arms 6 and 7, and they drive 2 bolts per hip."
RC: All four legs in place on the pallet.
%: XIC(ST4_Leg1_OnPal)XIC(ST4_Leg2_OnPal)XIC(ST4_Leg3_OnPal)XIC(ST4_Leg4_OnPal)OTE(ST4_AllLegs);
RC: Any leg on the pallet.
%: [XIC(ST4_Leg1_OnPal),XIC(ST4_Leg2_OnPal),XIC(ST4_Leg3_OnPal),XIC(ST4_Leg4_OnPal)]OTE(ST4_AnyLeg);
RC: ST4 may run.
%: XIC(Line_Auto)XIC(ZB_Power_OK)XIO(ALM_ST4_TO)XIO(ALM_ST4_Legs)XIO(ALM_ST4_Body)XIO(ALM_Arm4)XIO(ALM_Arm5)XIO(ALM_Arm6)XIO(ALM_Arm7)OTE(ST4_Run);
RC: Empty pallet at the stop, let it go by.
%: XIC(ST4_Run)EQU(ST4_Step,0)XIC(ST4_Pal_Pres)XIO(ST4_AnyLeg)TON(ST4_EmptyDly,500,0);
%: EQU(ST4_Step,0)XIC(ST4_EmptyDly.DN)MOV(90,ST4_Step);
RC: Some legs but not all four for 2 s. Leg check fails. Watchdog timers only run while the station may run, so a reset gives them a fresh start.
%: XIC(ST4_Run)EQU(ST4_Step,0)XIC(ST4_Pal_Pres)XIC(ST4_AnyLeg)XIO(ST4_AllLegs)TON(ST4_LegTO,2000,0);
RC: Full pallet but no body for 20 s.
%: XIC(ST4_Run)EQU(ST4_Step,0)XIC(ST4_Pal_Pres)XIC(ST4_AllLegs)XIO(ST4_Body_Pres)TON(ST4_BodyTO,20000,0);
RC: Step 0 to 10. Full pallet, body in the nest, all four robots home.
%: XIC(ST4_Run)EQU(ST4_Step,0)XIC(ST4_Pal_Pres)XIC(ST4_AllLegs)XIC(ST4_Body_Pres)XIC(Arm4.Sts_Home)XIC(Arm5.Sts_Home)XIC(Arm6.Sts_Home)XIC(Arm7.Sts_Home)[MOV(1,ST4_Pair),MOV(1,ST4_BoltNo),MOV(10,ST4_Step)];
RC: Steps 10 to 60. Body clamp closed.
%: GEQ(ST4_Step,10)LEQ(ST4_Step,60)OTE(ST4_Clamp_Sol);
RC: Step 10 to 20. Clamp made.
%: XIC(ST4_Run)EQU(ST4_Step,10)XIC(ST4_Clamped)MOV(20,ST4_Step);
RC: Step 20. Robot arms 4 and 5 run the pair program. Pair 1 is the left legs, pair 2 the right legs.
%: EQU(ST4_Step,20)[MOV(ST4_Pair,Arm4.Cmd_Prog),MOV(ST4_Pair,Arm5.Cmd_Prog)];
RC: Grippers keep their start on while they pick, present and hold.
%: GEQ(ST4_Step,20)LEQ(ST4_Step,50)XIC(ST4_Run)[OTE(Arm4.Cmd_Start),OTE(Arm5.Cmd_Start)];
RC: Step 20 to 30. Both legs held at the hips.
%: XIC(ST4_Run)EQU(ST4_Step,20)XIC(Arm4.Sts_Done)XIC(Arm5.Sts_Done)MOV(30,ST4_Step);
RC: Step 30. Blow a bolt up each tube until it sits in the nose.
%: XIC(ST4_Run)EQU(ST4_Step,30)XIO(Arm6_BoltAtNose)OTE(BF1_Feed);
%: XIC(ST4_Run)EQU(ST4_Step,30)XIO(Arm7_BoltAtNose)OTE(BF2_Feed);
RC: Step 30 to 40. Both noses loaded.
%: XIC(ST4_Run)EQU(ST4_Step,30)XIC(Arm6_BoltAtNose)XIC(Arm7_BoltAtNose)MOV(40,ST4_Step);
RC: Step 40. Bolt program = (pair - 1) x 2 + bolt number.
%: EQU(ST4_Step,40)SUB(ST4_Pair,1,ST4_BProg)MUL(ST4_BProg,2,ST4_BProg)ADD(ST4_BProg,ST4_BoltNo,ST4_BProg)[MOV(ST4_BProg,Arm6.Cmd_Prog),MOV(ST4_BProg,Arm7.Cmd_Prog)];
%: EQU(ST4_Step,40)XIC(ST4_Run)[OTE(Arm6.Cmd_Start),OTE(Arm7.Cmd_Start)];
RC: Step 40 to 50. Both bolts driven.
%: XIC(ST4_Run)EQU(ST4_Step,40)XIC(Arm6.Sts_Done)XIC(Arm7.Sts_Done)MOV(50,ST4_Step);
RC: Step 50. First bolt done, go feed the second.
%: XIC(ST4_Run)EQU(ST4_Step,50)EQU(ST4_BoltNo,1)[MOV(2,ST4_BoltNo),MOV(30,ST4_Step)];
RC: Step 50 to 60. Second bolt done, let the legs go.
%: XIC(ST4_Run)EQU(ST4_Step,50)EQU(ST4_BoltNo,2)MOV(60,ST4_Step);
RC: Step 60. Release both grippers, they go home.
%: EQU(ST4_Step,60)XIC(ST4_Run)[OTE(Arm4.Cmd_Release),OTE(Arm5.Cmd_Release)];
RC: Step 60 to 20. Left pair done, do the right pair.
%: XIC(ST4_Run)EQU(ST4_Step,60)XIC(Arm4.Sts_Home)XIC(Arm5.Sts_Home)EQU(ST4_Pair,1)[MOV(2,ST4_Pair),MOV(1,ST4_BoltNo),MOV(20,ST4_Step)];
RC: Step 60 to 70. Right pair done too.
%: XIC(ST4_Run)EQU(ST4_Step,60)XIC(Arm4.Sts_Home)XIC(Arm5.Sts_Home)EQU(ST4_Pair,2)MOV(70,ST4_Step);
RC: Step 70 to 80. Clamp is off past step 60, wait for the open switch.
%: XIC(ST4_Run)EQU(ST4_Step,70)XIC(ST4_Unclamped)MOV(80,ST4_Step);
RC: Steps 80 and 90. Drop the pallet stop so the empty pallet leaves. One OTE per output, so both steps share this rung.
%: [EQU(ST4_Step,80),EQU(ST4_Step,90)]XIC(ST4_Run)OTE(ST4_Stop_Down);
RC: Step 80. Drop the body stop until the new dog has left the nest, then let it pop back up for the next body.
%: EQU(ST4_Step,80)XIC(ST4_Run)XIO(ST4_BodyOut)OTE(BC_Nest_Stop_Down);
%: EQU(ST4_Step,80)XIO(ST4_Body_Pres)OTL(ST4_BodyOut);
RC: Step 80 to 0. Pallet and dog both gone.
%: XIC(ST4_Run)EQU(ST4_Step,80)XIO(ST4_Pal_Pres)XIC(ST4_BodyOut)[OTU(ST4_BodyOut),MOV(0,ST4_Step)];
RC: Step 90 to 0. Empty pallet gone.
%: XIC(ST4_Run)EQU(ST4_Step,90)XIO(ST4_Pal_Pres)MOV(0,ST4_Step);
RC: Body conveyor runs in auto. Bodies queue at the nest stop.
%: XIC(Line_Auto)XIC(ZB_Power_OK)OTE(BC_Run);
${stepTimer('ST4', 15000)}

ROUTINE ST5_Outfeed "Test pad. The new dog powers up, stands, takes a few steps, then walks to the new hire line."
RC: ST5 may run.
%: XIC(Line_Auto)XIO(ALM_ST5_TO)OTE(ST5_Run);
RC: Step 0 to 10. A finished dog is at the pad.
%: XIC(ST5_Run)EQU(ST5_Step,0)XIC(ST5_Dog_Pres)MOV(10,ST5_Step);
RC: Step 10. Tell the dog to power up and self test.
%: EQU(ST5_Step,10)XIC(ST5_Run)OTE(ST5_Test_Start);
RC: Step 10 to 20. Test passed.
%: XIC(ST5_Run)EQU(ST5_Step,10)XIC(ST5_Test_OK)MOV(20,ST5_Step);
RC: Step 20. Send the dog off.
%: EQU(ST5_Step,20)XIC(ST5_Run)OTE(ST5_Release);
RC: Step 20 to 0. Dog left the pad. Count it.
%: XIC(ST5_Run)EQU(ST5_Step,20)XIO(ST5_Dog_Pres)[CTU(Dogs_Built,?,?),MOV(0,ST5_Step)];
${stepTimer('ST5', 20000)}

ROUTINE Alarms "Latches the alarms the HMI shows. An alarm tag's description is its HMI text."
RC: Step timeouts and sequence checks.
%: [XIC(ST1_TO.DN),XIC(ST1_HomeTO.DN)]OTL(ALM_ST1_Index);
%: XIC(ST1_SeatTO.DN)OTL(ALM_ST1_Seat);
%: XIC(ST1_LCTO.DN)OTL(ALM_ST1_LC);
%: XIC(ST2_TO.DN)OTL(ALM_ST2_TO);
%: XIC(ST3_TO.DN)OTL(ALM_ST3_TO);
%: XIC(ST3_NestTO.DN)OTL(ALM_ST3_Nest);
%: XIC(ST3_PalTO.DN)OTL(ALM_ST3_Pal);
%: XIC(CV_PE_TO.DN)OTL(ALM_CV_PE);
%: XIO(CV_OL_OK)OTL(ALM_CV_OL);
%: XIC(ST4_TO.DN)OTL(ALM_ST4_TO);
%: XIC(ST4_LegTO.DN)OTL(ALM_ST4_Legs);
%: XIC(ST4_BodyTO.DN)OTL(ALM_ST4_Body);
%: XIC(ST5_TO.DN)OTL(ALM_ST5_TO);
RC: Robot faults. The robot's own message shows on the HMI next to the alarm.
%: XIC(Arm1.Sts_Fault)OTL(ALM_Arm1);
%: XIC(Arm2.Sts_Fault)OTL(ALM_Arm2);
%: XIC(Arm3.Sts_Fault)OTL(ALM_Arm3);
%: XIC(Arm4.Sts_Fault)OTL(ALM_Arm4);
%: XIC(Arm5.Sts_Fault)OTL(ALM_Arm5);
%: XIC(Arm6.Sts_Fault)OTL(ALM_Arm6);
%: XIC(Arm7.Sts_Fault)OTL(ALM_Arm7);
RC: Zone A side alarms (ST1, ST2, ST3, conveyor).
%: ${br(ZA.map(a => `XIC(${a})`))}OTE(ZA_Alarm);
RC: Zone B side alarms (ST4, ST5).
%: ${br(ZB.map(a => `XIC(${a})`))}OTE(ZB_Alarm);
%: [XIC(ZA_Alarm),XIC(ZB_Alarm)]OTE(Any_Alarm);
RC: Reset clears every alarm. If the cause is still there it comes right back.
%: XIC(Reset_Pulse)${br(ALMS.map(a => `OTU(${a})`))};
`;

  function build() {
    const aliases = IO.points.map(p => `ALIAS ${p.tag} ${p.addr} "${p.dev} ${p.desc}"`).join('\n');
    let n = 0;
    // number rungs per routine
    const progs = PROGS.split('\n').map(l => {
      if (/^ROUTINE /.test(l)) n = 0;
      return l.startsWith('%:') ? (n++) + l.slice(1) : l;
    }).join('\n');
    return 'DOG PROGRAM v1\n# DOG robot dog assembly line. Stock program.\n' + aliases + '\n' + TAGS.trim() + '\n' + progs;
  }
  DOG.PROGRAM_TEXT = build();
  DOG.ALARM_TAGS = ALMS;
})(typeof window !== 'undefined' ? window : globalThis);
