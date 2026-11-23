import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /*
    Fuera el indicador flotante de Next (la "N" abajo a la izquierda): tapaba
    el pie del sidebar y no es parte de la app. Apagarlo no esconde los
    errores: el overlay de compilación y de runtime sigue apareciendo, que es
    lo que sirve para trabajar.
  */
  devIndicators: false,
  /*
    El commit que se despliega, para detectar el desfase de versiones. Cada
    build regenera los IDs de las server actions, así que una pestaña abierta
    antes de un deploy llamaba a acciones que ya no existían y el formulario
    fallaba sin explicación. Con esto, la primera navegación después de un
    deploy recarga la página entera; lo que se envía sin navegar lo ataja
    `(app)/error.tsx`. Sin la variable —en desarrollo— no hace nada.
  */
  deploymentId: process.env.NEXT_DEPLOYMENT_ID || undefined,
};

export default nextConfig;
