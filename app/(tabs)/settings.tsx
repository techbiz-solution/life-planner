import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth-context';

export default function SettingsScreen() {
    const { user } = useAuth();

    return (
        <View style={styles.container}>
            <Text style={styles.title}>Settings</Text>
            <Text style={styles.email}>Signed in as: {user?.email}</Text>

            <TouchableOpacity
                style={styles.button}
                onPress={() => supabase.auth.signOut()}
            >
                <Text style={styles.buttonText}>Sign Out</Text>
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
    title: { fontSize: 24, fontWeight: 'bold', marginBottom: 20 },
    email: { fontSize: 16, marginBottom: 20, color: '#666' },
    button: {
        backgroundColor: '#ff3b30',
        paddingVertical: 12,
        paddingHorizontal: 30,
        borderRadius: 8,
    },
    buttonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
});
