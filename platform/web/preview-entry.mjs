import {startRuntime} from './preview.mjs';
const query=new URL(location.href).searchParams;
startRuntime({mode:query.get('scene'),query});
