// Everything the registration form needs after the first touch, in one file for one download: the checks, the sending and the later
// steps. RegistrationForm.tsx loads it with import() when the visitor first touches the form.
export { buildRegistrationBody, fieldMessages, readRegistrationAnswer, stepErrors } from '../../lib/registration/form-logic';
export { CheckStep, ContactStep, PlayersStep, RegistrationDone } from './RegistrationSteps';
