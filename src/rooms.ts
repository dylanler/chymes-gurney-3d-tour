export type Position = [number, number, number]
interface Viewpoint {
  eye: Position
  aim: Position
  fov: number
}
export interface Room extends Viewpoint {
  id: string
  title: string
  pin: Position
  alternate?: Viewpoint & {label:string}
  caption: string
  path: string
}

// Coordinates use the same source drawing units as the Blender model.
export const rooms: Room[] = [
  {id:'foyer',title:'Foyer',pin:[91,875,24],eye:[79,950,118],aim:[135,475,95],fov:84,
    caption:'The espresso entry door opens onto the dining area and lounge.',path:'M16 768H141V1056H16Z'},
  {id:'kitchen',title:'Kitchen',pin:[247,965,49],eye:[260,851,112],aim:[236,1003,88],fov:90,
    caption:'Mocha ceramic tiles frame the white upper and oak lower cabinets beside the dark fridge.',path:'M141 850H360V1056H141Z'},
  {id:'yard',title:'Yard',pin:[400,987,32],eye:[387,997,102],aim:[414,892,73],fov:99,
    caption:'The utility yard pairs stacked laundry appliances with a louvred screen.',path:'M365 847H461V1056H365Z'},
  {id:'dining',title:'Dining',pin:[120,695,65],eye:[247,568,115],aim:[105,742,100],fov:86,
    caption:'Five smoked-glass globes hang above the oak table and four cushioned chairs.',path:'M16 618H122V548H290V759H362V848H140V768H16Z'},
  {id:'living',title:'Living room',pin:[146,402,61],eye:[53,604,136],aim:[164,354,79],fov:92,
    alternate:{eye:[89,318,109],aim:[208,705,107],fov:87,label:'Look toward the dining table'},
    caption:'Two channel-tufted charcoal sofas frame the chevron rug, walnut coffee table and bay windows.',path:'M16 103L95 140 166 180 236 221 311 275 289 329V548H122V618H16Z'},
  {id:'master',title:'Master bedroom',pin:[502,658,67],eye:[426,517,104],aim:[530,711,92],fov:83,
    alternate:{eye:[506,535,92],aim:[518,743,84],fov:70,label:'Face the headboard'},
    caption:'Dual brass globe sconces flank the upholstered headboard and taupe geometric wall moulding.',path:'M289 485H545L599 549 651 611 710 695 754 759H289Z'},
  {id:'ensuite',title:'Master bath',pin:[379,417,50],eye:[365,469,112],aim:[375,386,73],fov:105,
    caption:'The en suite fits a glass shower and vanity into the triangular end of the room.',path:'M289 329L326 287 408 353 482 428V485H289Z'},
  {id:'bath',title:'Bath 1',pin:[511,916,37],eye:[495,863,116],aim:[518,969,67],fov:95,
    caption:'A shared bathroom with mosaic tiles and a glass shower opens off the hall.',path:'M461 846H558V1056H461Z'},
  {id:'bedroom',title:'Bedroom 1',pin:[679,952,64],eye:[606,818,115],aim:[730,973,77],fov:94,
    alternate:{eye:[734,956,99],aim:[614,808,79],fov:90,label:'See the mirrored wardrobe'},
    caption:'Two single beds sit beside the corner windows, opposite a mirrored wardrobe.',path:'M558 759H754L806 854 853 956 895 1056H558Z'}
]
export const roomOrder = ['living','dining','kitchen','master','bedroom','ensuite','bath','foyer','yard']
export const perimeter = [[16,103],[95,140],[166,180],[236,221],[311,275],[330,290],[408,353],[482,428],[545,488],[599,549],[651,611],[710,695],[754,759],[806,854],[853,956],[895,1056],[16,1056]]
