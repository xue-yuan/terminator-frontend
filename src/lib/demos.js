/**
 * Demo animations of how exercises are done, bundled under public/demos
 * (precached, so they work offline): `<id>.webp` loops the movement and
 * `<id>-still.webp` is one frame of it, both 180×180. A library entry names
 * one by id (its `demo`); the server only checks that it looks like an id.
 *
 * The media is © Gym visual (https://gymvisual.com/), from the exercise dataset
 * at github.com/hasaneyldrm/exercises-dataset, and must be shown with that
 * credit (DEMO_CREDIT) at no more than 180×180. The ids are the dataset's.
 * To add one: convert the dataset's videos/<id>-*.gif with
 * `gif2webp -q 75 -m 6 -mixed` and its images/<id>-*.jpg with
 * `magick <jpg> -quality 80 -define webp:method=6 <id>-still.webp`, then list it here.
 */
export const DEMOS = {
  '0025': 'Barbell bench press',
  '0027': 'Barbell bent over row',
  '0030': 'Barbell close-grip bench press',
  '0031': 'Barbell curl',
  '0032': 'Barbell deadlift',
  '0033': 'Barbell decline bench press',
  '0042': 'Barbell front squat',
  '0043': 'Barbell full squat',
  '0047': 'Barbell incline bench press',
  '0060': 'Barbell lying triceps extension skull crusher',
  '0070': 'Barbell preacher curl',
  '0085': 'Barbell romanian deadlift',
  '0117': 'Barbell sumo deadlift',
  '0120': 'Barbell upright row',
  '0155': 'Cable cross-over variation',
  '0162': 'Cable front raise',
  '0175': 'Cable kneeling crunch',
  '0192': 'Cable one arm lateral raise',
  '0194': 'Cable overhead triceps extension (rope attachment)',
  '0198': 'Cable pulldown',
  '0201': 'Cable pushdown',
  '0218': 'Cable seated wide-grip row',
  '0225': 'Cable standing cross-over high reverse fly',
  '0227': 'Cable standing fly',
  '0233': 'Cable standing rear delt row (with rope)',
  '0238': 'Cable straight arm pulldown',
  '0243': 'Cable twist',
  '0251': 'Chest dip',
  '0274': 'Crunch floor',
  '0289': 'Dumbbell bench press',
  '0292': 'Dumbbell one arm bent-over row',
  '0294': 'Dumbbell biceps curl',
  '0308': 'Dumbbell fly',
  '0310': 'Dumbbell front raise',
  '0313': 'Dumbbell hammer curl',
  '0314': 'Dumbbell incline bench press',
  '0318': 'Dumbbell incline curl',
  '0326': 'Dumbbell incline rear lateral raise',
  '0334': 'Dumbbell lateral raise',
  '0336': 'Dumbbell lunge',
  '0405': 'Dumbbell seated shoulder press',
  '0406': 'Dumbbell shrug',
  '0410': 'Dumbbell single leg split squat',
  '0430': 'Dumbbell standing triceps extension',
  '0472': 'Hanging leg raise',
  '0489': 'Hyperextension',
  '0571': 'Lever alternating narrow grip seated row',
  '0577': 'Lever chest press',
  '0579': 'Lever front pulldown',
  '0585': 'Lever leg extension',
  '0587': 'Lever military press',
  '0594': 'Lever seated calf raise',
  '0596': 'Lever seated fly',
  '0597': 'Lever seated hip abduction',
  '0598': 'Lever seated hip adduction',
  '0599': 'Lever seated leg curl',
  '0602': 'Lever seated reverse fly',
  '0605': 'Lever standing calf raise',
  '0606': 'Lever t bar row',
  '0652': 'Pull-up',
  '0662': 'Push-up',
  '0687': 'Russian twist',
  '0705': 'Side bridge',
  '0739': 'Sled 45° leg press',
  '0743': 'Sled hack squat',
  '0857': 'Wheel rollerout',
  '0861': 'Cable seated row',
  '0868': 'Cable curl',
  1299: 'Lever incline chest press',
  1300: 'Lever decline chest press',
  1326: 'Chin-up',
  1350: 'Lever seated row',
  1409: 'Barbell glute bridge',
  1457: 'Barbell standing wide military press',
  1760: 'Dumbbell goblet squat',
  1767: 'Weighted triceps dip on high parallel bars',
  2135: 'Weighted front plank',
  2137: 'Dumbbell arnold press',
  2138: 'Stationary bike',
  2141: 'Walk elliptical cross trainer',
  2311: 'Walking on stepmill',
  2612: 'Jump rope',
  2963: 'Captains chair straight leg raise',
  3419: 'L-sit on floor',
  3666: 'Walking on incline treadmill',
};

export const DEMO_CREDIT = '© Gym visual';

/** The id if the app has that demo, else null (a newer one the server knows, or none). */
export const knownDemo = (id) => (id && Object.hasOwn(DEMOS, id) ? id : null);
export const demoClip = (id) => `/demos/${id}.webp`;
export const demoStill = (id) => `/demos/${id}-still.webp`;
