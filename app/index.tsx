import { Redirect } from 'expo-router';

export default function Index() {
    // TODO: Add auth check logic
    const isAuthenticated = true; // Temporary mock

    if (isAuthenticated) {
        return <Redirect href="/(tabs)" />;
    }

    return <Redirect href="/(auth)/login" />;
}
