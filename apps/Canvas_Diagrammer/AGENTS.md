# Canvas_Diagrammer
/storage/emulated/0/Admin/Dev/Repos/Canvas_Diagrammer

STEP 1: 
Immediately study my 105 BEJSON Libraries, take note of how lib bejson core and validators are imported by all other families ... Summarize your findings to me.
/storage/emulated/0/Admin/Libraries/libraries_105/

STEP 2: Study the canvas core and how it imports BEJSON CORE in the lib subfolder... Summarize your findings for me ...
/storage/emulated/0/Admin/Dev/Repos/Canvas_Core_Framework/
our projects copy:
 /storage/emulated/0/Admin/Dev/Repos/Canvas_Diagrammer/lib/lib_bejson_canvas_core.js
 
⁹STEP 3: Study how Canvas Flow builds on top of the Canvas Core never modifying anything below it. Summarize your findings to me...
/storage/emulated/0/Admin/Dev/Repos/Canvas_Core_Framework/


STEP 4: We are going to build Canvas Diagrammer, it will sit on top of a forked Canvas Core just like flow did... Read my plan below follow instructions. Pure vanilla JavaScript. No flask. Anj libs needed create the lib bejson canvas giagrammer family.



## Canvas Core Framework
Canvas_Diagrammer WILL BE BL built off the back of the Canvas Core FrameworK. The cLGEJDON CORE AND CANVAS CORE libraries are immutable to prevent breaking other apps that also use the framework. 
/storage/emulated/0/Admin/Dev/Repos/Canvas_Diagrammer/
/storage/emulated/0/Admin/Dev/Repos/Canvas_Core_Framework/
/storage/emulated/0/Admin/Dev/Repos/Canvas_Diagrammer/AGENTS.md



## Constraints
- DO NOT ALTER CANVAS CORE OR LIB_BEJSON_CORE FAMILY LIBRARIES, EVER, ONLY USE HHRM AS THEY ARE IN THE LIB/ SUBDIRECTORY.
- IF YOU ENCOUNTER A BUG SOLVE IT AT THE APPLICATION LEVEL AND WRITE A DETAILED BUG REPORT IN THE APPS DEV/ FOLDER. 
- BEJSON_CORE AND MFDB_CORE ARE IMPORTED BY CANVAS_CORE,  ONLY AFTER VALIDATION HAS PASSED VIA LIB_BEJSON_CORE VALIDATOR AND CANVAS CORE VALIDATORS. Use lib bejson core field cache and Ressilliant PID concurrency prevention, always write to BEJFON Files via lib BEJSON  Core. lib_bejson_canvas_diagrammer library family must have its own validator that calls the family core which will call lib bejson core when mutating data  and the lib_bejson_core for all file bejson file mutations.

## Schema
Each shape will be an MFDB entity in an MFDB database, mapped by a shape ID to a center x,y point  on the canvas. Diagrams will be importable or exportable as a chunked 1.32 option with the diagram MFDB being chunked into a single file export. This is all handled by lib bejson core 

## Dual Tools

We will be building two tools that manage the data in parity. Pure Node Vanilla JS CLI and a Vanilla app with a UI app, based off the template below... 
Template: 

## CLI
We will need the CLI Tool built with my my loaded chamber smconcept. Select-File, Select-Shape Select-Line will persistently select canvas objects bv their ID for using targeted actions such as changing their position or properties. 

Line-Move (pos)
Line-Connect (pos), (pos) or by ID

 I suggest you continue reading, plan the UI then plan and map every command you need.



# Interface

## Drop Down
When you start the app we should be forced to either create a new diagram or load one by importing a 132 diagram chunk. 

## Drop Down Top Menu
File export and import should be available for file handing one on the canvas. Edit > Properties for general canvas properties.

# Diagram Tools
Add basic shapes to the diagrammer such as square, circle, rectangle, diamond to the lower toolbar displaying when the shape tool is visible. 
- Add a top toolbar paint tool for dropping paint onto shapes. Paint will only come in shades of gray (light or dark theme depended) and will automatically invert the font color (see theme above), or #DE2626 red paint. Paint tool will paint and change the nodes background and font. Inverting font against the gray based klon current theme.
- Line toolwill be needed when shapes are selected it should show 4 node anchors on the outside of the shape. A neutral flow, or directional flow toggle should appear when selecting a line with your selector or  long pressing the line should give you a dialog flow toggle or delete option.

## Shape Long Press
A properties panel sidebar will open on long press of a shape so you can view or edit the shape, configurable options on the panel:

Shape_Label:
Shape_Context:
Shape_Position: 
Shape_Color: 
Add Field:

# Diagram Layer:
BEHTML usually has layers defined incrementing the Z Axis by 32px. Assuming the bottom layer is layer 1, (may or may not be at 32px, depending on the editor, you need to figure that out, this is the order of layers the canvas should hold for each part of Canvas:

Layer 0: (Canvas header, toolbars)
Layer 1: (Reserved for future undisclosed reasons)
Layer 2:  (Reserved for future undisclosed reasons)
Layer 3: Connector Lines - Appearing to connect from behind shapes.
Layer 4: Shapes
Layer 5: (Reserved for Dialog Windows, alerts)
Layer 6: Property Panel (Full screen overlay, x to close)

Suggestions:
1. Create a constants file for declaring the layers and their Z axis value, map the canvas tothe variables.






# Selection Toolbar
When selecting a shape, a toolbar just above the shape will appear  horizontal and compact, with quick options for the shape.


Add various shapes



## FIRST INSTRUCTIONS 
TASK 1: Create a plan for ALL needed CLI COMMANDS for full control of canvas and  dirgrammer. Write a report in dev Prebuild Report, report and ambiguities or issues  notes in there. Output plans in dev/planning/CLI.md and your report at dev/prebuild.md

Stand by wait for further instructions 



## INSTRUCTIONS
Nodes should be either #DE2626 or gray. A **dark theme would use red and shades of light grey with black font** and light theme using red and shades of dark grey yeah I nodes with white font.
.
