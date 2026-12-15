import {startDiagnostic} from './diagnostic-entry.mjs';
const query=new URL(location.href).searchParams;
startDiagnostic({mode:query.get('scene'),query});
